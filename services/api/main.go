package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync/atomic"
	"time"
)

type runRecord struct {
	ID          string          `json:"id"`
	CreatedAt   time.Time       `json:"created_at"`
	InputSHA256 string          `json:"input_sha256"`
	Result      json.RawMessage `json:"result"`
}
type simulateRequest struct {
	Policy string `json:"policy"`
	Impact string `json:"impact"`
}
type rustRequest struct {
	Dataset json.RawMessage `json:"dataset"`
	Policy  string          `json:"policy"`
	Impact  string          `json:"impact"`
}

var (
	root       string
	runDir     string
	sequence   atomic.Uint64
	computeSem = make(chan struct{}, 2)
)

func main() {
	root = os.Getenv("CARBONSHIFT_ROOT")
	if root == "" {
		root, _ = os.Getwd()
	}
	runDir = os.Getenv("CARBONSHIFT_RUN_DIR")
	if runDir == "" {
		runDir = filepath.Join(root, "data", "processed", "runs")
	}
	mux := newHandler()

	addr := env("CARBONSHIFT_API_ADDR", ":8080")
	var listener net.Listener
	var err error

	if os.Getenv("CARBONSHIFT_API_ADDR") != "" {
		listener, err = net.Listen("tcp", addr)
		if err != nil {
			slog.Error("api listen failed", "addr", addr, "error", err)
			os.Exit(1)
		}
	} else {
		// Try default :8080, fallback to next ports if in use
		basePort := 8080
		for port := basePort; port < basePort+50; port++ {
			candidate := fmt.Sprintf(":%d", port)
			listener, err = net.Listen("tcp", candidate)
			if err == nil {
				addr = candidate
				break
			}
		}
		if listener == nil {
			slog.Error("api listen failed on ports 8080-8129", "error", err)
			os.Exit(1)
		}
	}

	// Persist bound address for clients and dev runners
	_ = os.MkdirAll(filepath.Join(root, ".cache"), 0o755)
	_ = os.WriteFile(filepath.Join(root, ".cache", "api-addr"), []byte(listener.Addr().String()), 0o644)

	server := &http.Server{Handler: withLogging(mux), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 45 * time.Second, IdleTimeout: 60 * time.Second}
	slog.Info("CarbonShift API ready", "addr", listener.Addr().String(), "root", root)
	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("api stopped", "error", err)
		os.Exit(1)
	}
}

func newHandler() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", health)
	mux.HandleFunc("GET /api/v1/system/health", health)
	mux.HandleFunc("GET /api/v1/demo", demo)
	mux.HandleFunc("GET /api/v1/overview", demo)
	mux.HandleFunc("GET /api/v1/regions", regions)
	mux.HandleFunc("GET /api/v1/workloads", workloads)
	mux.HandleFunc("GET /api/v1/policies", policies)
	mux.HandleFunc("POST /api/v1/simulations", simulate)
	mux.HandleFunc("POST /api/v1/optimizations", optimize)
	mux.HandleFunc("GET /api/v1/simulations", listRuns)
	mux.HandleFunc("GET /api/v1/simulations/{id}", getRun)
	return mux
}

func env(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
func withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		slog.Info("request", "method", r.Method, "path", r.URL.Path, "duration_ms", time.Since(start).Milliseconds())
	})
}
func jsonResponse(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
func errorResponse(w http.ResponseWriter, status int, code, message string) {
	jsonResponse(w, status, map[string]any{"error": map[string]string{"code": code, "message": message}})
}
func readDataset() ([]byte, error) {
	return os.ReadFile(filepath.Join(root, "data", "fixtures", "demo.json"))
}
func health(w http.ResponseWriter, r *http.Request) {
	jsonResponse(w, http.StatusOK, map[string]any{"status": "ok", "service": "carbonshift-api", "scheduler": "rust-cli", "checked_at": time.Now().UTC()})
}
func demo(w http.ResponseWriter, r *http.Request) {
	b, err := readDataset()
	if err != nil {
		errorResponse(w, 500, "dataset_unavailable", err.Error())
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(b)
}
func projection(w http.ResponseWriter, field string) {
	b, err := readDataset()
	if err != nil {
		errorResponse(w, 500, "dataset_unavailable", err.Error())
		return
	}
	var d map[string]json.RawMessage
	if json.Unmarshal(b, &d) != nil {
		errorResponse(w, 500, "dataset_invalid", "The bundled demonstration scenario could not be parsed.")
		return
	}
	v := d[field]
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write(v)
}
func regions(w http.ResponseWriter, r *http.Request)   { projection(w, "regions") }
func workloads(w http.ResponseWriter, r *http.Request) { projection(w, "workloads") }
func policies(w http.ResponseWriter, r *http.Request) {
	jsonResponse(w, 200, []map[string]string{
		{"id": "baseline", "name": "First-come, first-served", "description": "Earliest feasible placement in arrival order."},
		{"id": "earliest_deadline", "name": "Earliest deadline first", "description": "Prioritize jobs with the nearest deadline."},
		{"id": "priority", "name": "Priority based", "description": "Prioritize higher configured workload priority, then deadline."},
		{"id": "load_balanced", "name": "Load balanced", "description": "Minimize projected CPU, GPU, and memory utilization without using grid impact."},
		{"id": "carbon_temporal", "name": "Carbon aware · temporal", "description": "Keep the first feasible region and shift the workload within its execution window."},
		{"id": "carbon_spatial", "name": "Carbon aware · spatial", "description": "Keep the earliest start and choose among feasible regions using the selected impact."},
		{"id": "carbon", "name": "Carbon aware · hybrid", "description": "Search eligible regions and execution times using the selected impact."},
	})
}

func simulate(w http.ResponseWriter, r *http.Request) {
	select {
	case computeSem <- struct{}{}:
		defer func() { <-computeSem }()
	default:
		errorResponse(w, 429, "simulation_limit", "Two simulations are already running. Retry shortly.")
		return
	}
	defer r.Body.Close()
	r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
	var req simulateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, 400, "invalid_request", "Expected JSON with policy and impact fields.")
		return
	}
	if req.Policy != "baseline" && req.Policy != "earliest_deadline" && req.Policy != "priority" && req.Policy != "load_balanced" && req.Policy != "carbon_temporal" && req.Policy != "carbon_spatial" && req.Policy != "carbon" {
		errorResponse(w, 400, "invalid_policy", "policy must match an identifier returned by GET /api/v1/policies.")
		return
	}
	if req.Impact != "carbon" && req.Impact != "water" {
		errorResponse(w, 400, "invalid_impact", "impact must be carbon or water.")
		return
	}
	dataset, err := readDataset()
	if err != nil {
		errorResponse(w, 500, "dataset_unavailable", err.Error())
		return
	}
	input, _ := json.Marshal(rustRequest{Dataset: dataset, Policy: req.Policy, Impact: req.Impact})
	cliBin := filepath.Join(root, "target", "release", "scheduler-cli")
	var output []byte
	if _, statErr := os.Stat(cliBin); statErr == nil {
		output, err = invokeEngine(r.Context(), cliBin, nil, input)
	} else {
		output, err = invokeEngine(r.Context(), "cargo", []string{"run", "--quiet", "--release", "-p", "scheduler-cli"}, input)
	}
	if err != nil {
		slog.Error("scheduler failed", "error", err)
		errorResponse(w, 503, "scheduler_failed", "The Rust scheduling engine could not complete this run.")
		return
	}
	persistResult(w, input, output)
}

func optimize(w http.ResponseWriter, r *http.Request) {
	select {
	case computeSem <- struct{}{}:
		defer func() { <-computeSem }()
	default:
		errorResponse(w, 429, "simulation_limit", "Two simulations are already running. Retry shortly.")
		return
	}
	defer r.Body.Close()
	r.Body = http.MaxBytesReader(w, r.Body, 8<<10)
	var req simulateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		errorResponse(w, 400, "invalid_request", "Expected JSON with an impact field.")
		return
	}
	if req.Impact != "carbon" && req.Impact != "water" {
		errorResponse(w, 400, "invalid_impact", "impact must be carbon or water.")
		return
	}
	dataset, err := readDataset()
	if err != nil {
		errorResponse(w, 500, "dataset_unavailable", err.Error())
		return
	}
	input, _ := json.Marshal(rustRequest{Dataset: dataset, Policy: "ortools_cp_sat", Impact: req.Impact})
	output, err := invokeEngine(r.Context(), "uv", []string{"run", "--locked", "--project", "services/optimizer", "python", "services/optimizer/main.py"}, input)
	if err != nil {
		slog.Error("CP-SAT optimization failed", "error", err)
		errorResponse(w, 503, "optimizer_failed", "The OR-Tools optimizer could not complete this run. Run `make setup` first.")
		return
	}
	persistResult(w, input, output)
}

func invokeEngine(parent context.Context, executable string, args []string, input []byte) ([]byte, error) {
	ctx, cancel := context.WithTimeout(parent, 40*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, executable, args...)
	cmd.Dir = root
	env := os.Environ()
	if os.Getenv("DEVELOPER_DIR") == "" {
		if _, statErr := os.Stat("/Library/Developer/CommandLineTools"); statErr == nil {
			env = append(env, "DEVELOPER_DIR=/Library/Developer/CommandLineTools")
		}
	}
	cmd.Env = append(env, "UV_CACHE_DIR="+filepath.Join(root, ".cache", "uv"))
	cmd.Stdin = strings.NewReader(string(input))
	return cmd.Output()
}

func persistResult(w http.ResponseWriter, input, output []byte) {
	var result map[string]any
	if err := json.Unmarshal(output, &result); err != nil {
		errorResponse(w, 500, "invalid_scheduler_output", "The scheduling engine returned an invalid result.")
		return
	}
	created := time.Now().UTC()
	digest := sha256.Sum256(append(append(input, output...), []byte(fmt.Sprint(created.UnixNano(), sequence.Add(1)))...))
	inputDigest := sha256.Sum256(input)
	record := runRecord{ID: "run_" + hex.EncodeToString(digest[:6]), CreatedAt: created, InputSHA256: hex.EncodeToString(inputDigest[:]), Result: json.RawMessage(output)}
	if err := os.MkdirAll(runDir, 0o750); err != nil {
		errorResponse(w, 500, "artifact_store_failed", "Could not create the local run artifact directory.")
		return
	}
	serialized, _ := json.MarshalIndent(record, "", "  ")
	tmp, err := os.CreateTemp(runDir, ".run-*.tmp")
	if err != nil {
		errorResponse(w, 500, "artifact_store_failed", "Could not stage the run artifact.")
		return
	}
	name := tmp.Name()
	defer os.Remove(name)
	if _, err = tmp.Write(serialized); err == nil {
		err = tmp.Sync()
	}
	_ = tmp.Close()
	if err == nil {
		err = os.Rename(name, filepath.Join(runDir, record.ID+".json"))
	}
	if err != nil {
		errorResponse(w, 500, "artifact_store_failed", "Could not persist the run artifact.")
		return
	}
	jsonResponse(w, 201, record)
}

func listRuns(w http.ResponseWriter, r *http.Request) {
	entries, err := os.ReadDir(runDir)
	if errors.Is(err, os.ErrNotExist) {
		jsonResponse(w, 200, []runRecord{})
		return
	}
	if err != nil {
		errorResponse(w, 500, "artifact_store_failed", "Could not read local experiment artifacts.")
		return
	}
	records := make([]runRecord, 0, len(entries))
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		b, readErr := os.ReadFile(filepath.Join(runDir, e.Name()))
		if readErr != nil {
			continue
		}
		var item runRecord
		if json.Unmarshal(b, &item) == nil {
			records = append(records, item)
		}
	}
	sort.Slice(records, func(i, j int) bool { return records[i].CreatedAt.After(records[j].CreatedAt) })
	jsonResponse(w, 200, records)
}
func getRun(w http.ResponseWriter, r *http.Request) {
	id := filepath.Base(r.PathValue("id"))
	if !strings.HasPrefix(id, "run_") {
		errorResponse(w, 400, "invalid_run_id", "Run identifiers must begin with run_.")
		return
	}
	b, err := os.ReadFile(filepath.Join(runDir, id+".json"))
	if errors.Is(err, os.ErrNotExist) {
		errorResponse(w, 404, "run_not_found", "No saved run matches that identifier.")
		return
	}
	if err != nil {
		errorResponse(w, 500, "artifact_store_failed", "Could not read the requested experiment artifact.")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_, _ = io.Copy(w, strings.NewReader(string(b)))
}
