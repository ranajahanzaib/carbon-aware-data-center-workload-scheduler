package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestHealthAndDemoContracts(t *testing.T) {
	root = filepath.Clean(filepath.Join("..", ".."))
	runDir = filepath.Join(t.TempDir(), "runs")
	h := newHandler()
	for _, route := range []string{"/api/v1/health", "/api/v1/demo", "/api/v1/regions", "/api/v1/workloads", "/api/v1/policies"} {
		t.Run(route, func(t *testing.T) {
			response := httptest.NewRecorder()
			h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, route, nil))
			if response.Code != http.StatusOK {
				t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
			}
			var value any
			if err := json.Unmarshal(response.Body.Bytes(), &value); err != nil {
				t.Fatalf("invalid JSON: %v", err)
			}
		})
	}
}

func TestSimulationRejectsInvalidPolicy(t *testing.T) {
	root = filepath.Clean(filepath.Join("..", ".."))
	h := newHandler()
	request := httptest.NewRequest(http.MethodPost, "/api/v1/simulations", strings.NewReader(`{"policy":"invented","impact":"carbon"}`))
	response := httptest.NewRecorder()
	h.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s", response.Code, response.Body.String())
	}
}

func TestPoliciesAdvertiseImplementedStrategies(t *testing.T) {
	root = filepath.Clean(filepath.Join("..", ".."))
	h := newHandler()
	response := httptest.NewRecorder()
	h.ServeHTTP(response, httptest.NewRequest(http.MethodGet, "/api/v1/policies", nil))
	var policies []map[string]string
	if err := json.Unmarshal(response.Body.Bytes(), &policies); err != nil {
		t.Fatal(err)
	}
	if len(policies) != 7 {
		t.Fatalf("got %d policies, want 7", len(policies))
	}
	seen := map[string]bool{}
	for _, policy := range policies {
		seen[policy["id"]] = true
	}
	for _, want := range []string{"baseline", "earliest_deadline", "priority", "load_balanced", "carbon_temporal", "carbon_spatial", "carbon"} {
		if !seen[want] {
			t.Errorf("policy %q missing from catalog", want)
		}
	}
}

func TestFixtureExists(t *testing.T) {
	root = filepath.Clean(filepath.Join("..", ".."))
	if _, err := os.Stat(filepath.Join(root, "data", "fixtures", "demo.json")); err != nil {
		t.Fatal(err)
	}
}
