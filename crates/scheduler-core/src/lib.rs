use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Region {
    pub id: String,
    pub name: String,
    pub latitude: f64,
    pub longitude: f64,
    pub cpu_cores: u32,
    pub gpu_units: u32,
    pub memory_gib: u32,
    pub pue: f64,
    pub profiles: Vec<Profile>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Profile {
    pub hour: usize,
    pub co2e_g_per_kwh: f64,
    pub water_l_per_kwh: f64,
    pub renewable_share: f64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Workload {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub priority: u8,
    pub cpu_cores: u32,
    pub gpu_units: u32,
    pub memory_gib: u32,
    pub duration_hours: usize,
    pub release_hour: usize,
    pub deadline_hour: usize,
    pub energy_kwh_per_hour: f64,
    pub allowed_regions: Vec<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Dataset {
    pub title: String,
    pub provenance: String,
    pub horizon_hours: usize,
    pub regions: Vec<Region>,
    pub workloads: Vec<Workload>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Request {
    pub dataset: Dataset,
    pub policy: String,
    pub impact: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Assignment {
    pub workload_id: String,
    pub workload_name: String,
    pub region_id: String,
    pub region_name: String,
    pub start_hour: usize,
    pub finish_hour: usize,
    pub delay_hours: usize,
    pub energy_kwh: f64,
    pub co2e_g: f64,
    pub water_l: f64,
    pub reason: String,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct Metrics {
    pub scheduled: usize,
    pub unscheduled: usize,
    pub deadline_satisfaction_pct: f64,
    pub energy_kwh: f64,
    pub facility_energy_kwh: f64,
    pub co2e_kg: f64,
    pub water_l: f64,
    pub mean_delay_hours: f64,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct ResultSet {
    pub policy: String,
    pub impact: String,
    pub assignments: Vec<Assignment>,
    pub unscheduled_ids: Vec<String>,
    pub metrics: Metrics,
    pub capacity_valid: bool,
    pub provenance: String,
}

#[derive(Default)]
struct Usage {
    cpu: Vec<u32>,
    gpu: Vec<u32>,
    memory: Vec<u32>,
}

pub fn schedule(req: &Request) -> ResultSet {
    let data = &req.dataset;
    let mut usage: HashMap<String, Usage> = data
        .regions
        .iter()
        .map(|r| {
            (
                r.id.clone(),
                Usage {
                    cpu: vec![0; data.horizon_hours],
                    gpu: vec![0; data.horizon_hours],
                    memory: vec![0; data.horizon_hours],
                },
            )
        })
        .collect();
    let mut jobs = data.workloads.clone();
    // Stable order makes the greedy simulation reproducible while reducing fragmentation.
    jobs.sort_by(|a, b| match req.policy.as_str() {
        "earliest_deadline" => {
            (a.deadline_hour, a.release_hour, &a.id).cmp(&(b.deadline_hour, b.release_hour, &b.id))
        }
        "priority" => (
            std::cmp::Reverse(a.priority),
            a.deadline_hour,
            a.release_hour,
            &a.id,
        )
            .cmp(&(
                std::cmp::Reverse(b.priority),
                b.deadline_hour,
                b.release_hour,
                &b.id,
            )),
        _ => (a.release_hour, std::cmp::Reverse(a.duration_hours), &a.id).cmp(&(
            b.release_hour,
            std::cmp::Reverse(b.duration_hours),
            &b.id,
        )),
    });
    let mut assignments = Vec::new();
    let mut unscheduled_ids = Vec::new();
    for job in jobs {
        let latest_start = job
            .deadline_hour
            .saturating_sub(job.duration_hours)
            .min(data.horizon_hours.saturating_sub(job.duration_hours));
        let earliest = job.release_hour.min(data.horizon_hours);
        let temporal_region = if req.policy == "carbon_temporal" {
            data.regions
                .iter()
                .find(|region| {
                    (job.allowed_regions.is_empty() || job.allowed_regions.contains(&region.id))
                        && job.cpu_cores <= region.cpu_cores
                        && job.gpu_units <= region.gpu_units
                        && job.memory_gib <= region.memory_gib
                        && job.duration_hours > 0
                        && job.duration_hours <= data.horizon_hours
                        && earliest <= latest_start
                        && (earliest..=latest_start).any(|start| {
                            (start..start + job.duration_hours).all(|h| {
                                let u = &usage[&region.id];
                                u.cpu[h] + job.cpu_cores <= region.cpu_cores
                                    && u.gpu[h] + job.gpu_units <= region.gpu_units
                                    && u.memory[h] + job.memory_gib <= region.memory_gib
                            })
                        })
                })
                .map(|region| region.id.as_str())
        } else {
            None
        };
        let mut candidates: Vec<(f64, usize, usize)> = Vec::new();
        for (ri, region) in data.regions.iter().enumerate() {
            if temporal_region.is_some_and(|id| region.id != id) {
                continue;
            }
            if !job.allowed_regions.is_empty() && !job.allowed_regions.contains(&region.id) {
                continue;
            }
            if job.cpu_cores > region.cpu_cores
                || job.gpu_units > region.gpu_units
                || job.memory_gib > region.memory_gib
            {
                continue;
            }
            if earliest > latest_start
                || job.duration_hours == 0
                || job.duration_hours > data.horizon_hours
            {
                continue;
            }
            for start in earliest..=latest_start {
                if req.policy == "carbon_spatial" && start != earliest {
                    continue;
                }
                let finish = start + job.duration_hours;
                let free = (start..finish).all(|h| {
                    let u = &usage[&region.id];
                    u.cpu[h] + job.cpu_cores <= region.cpu_cores
                        && u.gpu[h] + job.gpu_units <= region.gpu_units
                        && u.memory[h] + job.memory_gib <= region.memory_gib
                });
                if !free {
                    continue;
                }
                let intensity = (start..finish)
                    .map(|h| {
                        region
                            .profiles
                            .get(h)
                            .map(|p| {
                                if req.impact == "water" {
                                    p.water_l_per_kwh * 100.0
                                } else {
                                    p.co2e_g_per_kwh
                                }
                            })
                            .unwrap_or(f64::INFINITY)
                    })
                    .sum::<f64>()
                    / job.duration_hours.max(1) as f64;
                // Load balancing minimizes projected utilization independently of grid impact.
                let score = match req.policy.as_str() {
                    "baseline" | "earliest_deadline" | "priority" => (start * 10_000 + ri) as f64,
                    "load_balanced" => {
                        let u = &usage[&region.id];
                        (start..finish)
                            .map(|h| {
                                let cpu = (u.cpu[h] + job.cpu_cores) as f64
                                    / region.cpu_cores.max(1) as f64;
                                let gpu = if region.gpu_units == 0 {
                                    0.0
                                } else {
                                    (u.gpu[h] + job.gpu_units) as f64 / region.gpu_units as f64
                                };
                                let mem = (u.memory[h] + job.memory_gib) as f64
                                    / region.memory_gib.max(1) as f64;
                                cpu + gpu + mem
                            })
                            .sum::<f64>()
                            / job.duration_hours.max(1) as f64
                            + (start - earliest) as f64 * 0.15
                            + ri as f64 * 0.001
                    }
                    _ => intensity + (start - earliest) as f64 * 0.15 + ri as f64 * 0.001,
                };
                candidates.push((score, start, ri));
            }
        }
        candidates.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)).then(a.2.cmp(&b.2)));
        if let Some((_, start, ri)) = candidates.first().copied() {
            let region = &data.regions[ri];
            let finish = start + job.duration_hours;
            let energy = job.energy_kwh_per_hour * job.duration_hours as f64;
            let mut co2 = 0.0;
            let mut water = 0.0;
            for h in start..finish {
                let profile = &region.profiles[h];
                co2 += job.energy_kwh_per_hour * region.pue * profile.co2e_g_per_kwh;
                water += job.energy_kwh_per_hour * region.pue * profile.water_l_per_kwh;
                let u = usage.get_mut(&region.id).unwrap();
                u.cpu[h] += job.cpu_cores;
                u.gpu[h] += job.gpu_units;
                u.memory[h] += job.memory_gib;
            }
            let reason = match req.policy.as_str() {
                "baseline" => "Earliest feasible placement under first-come, first-served ordering".to_string(),
                "earliest_deadline" => "Placed using earliest-deadline-first workload ordering".to_string(),
                "priority" => format!("Placed using priority {} with deadline and ID tie-breaking", job.priority),
                "load_balanced" => "Selected the feasible placement with the lowest projected CPU, GPU, and memory utilization".to_string(),
                "carbon_temporal" => format!("Kept the first feasible region ({}) and shifted within its window to lower the selected impact", region.id),
                "carbon_spatial" => format!("Kept the earliest feasible start and selected region {} by the selected impact profile", region.id),
                _ => format!("Selected {} at hour {} using the lowest feasible {} profile", region.id, start, if req.impact == "water" { "water-intensity" } else { "carbon-intensity" }),
            };
            assignments.push(Assignment {
                workload_id: job.id,
                workload_name: job.name,
                region_id: region.id.clone(),
                region_name: region.name.clone(),
                start_hour: start,
                finish_hour: finish,
                delay_hours: start.saturating_sub(job.release_hour),
                energy_kwh: energy,
                co2e_g: co2,
                water_l: water,
                reason,
            });
        } else {
            unscheduled_ids.push(job.id);
        }
    }
    assignments.sort_by_key(|a| (a.start_hour, a.region_id.clone(), a.workload_id.clone()));
    let n = assignments.len();
    let energy = assignments.iter().map(|a| a.energy_kwh).sum::<f64>();
    let facility = assignments
        .iter()
        .map(|a| {
            a.energy_kwh
                * data
                    .regions
                    .iter()
                    .find(|r| r.id == a.region_id)
                    .map(|r| r.pue - 1.0)
                    .unwrap_or(0.0)
        })
        .sum::<f64>()
        + energy;
    let co2 = assignments.iter().map(|a| a.co2e_g).sum::<f64>();
    let water = assignments.iter().map(|a| a.water_l).sum::<f64>();
    let delay = if n == 0 {
        0.0
    } else {
        assignments
            .iter()
            .map(|a| a.delay_hours as f64)
            .sum::<f64>()
            / n as f64
    };
    let capacity_valid = validate_schedule(data, &assignments);
    ResultSet {
        policy: req.policy.clone(),
        impact: req.impact.clone(),
        assignments,
        unscheduled_ids,
        metrics: Metrics {
            scheduled: n,
            unscheduled: req.dataset.workloads.len() - n,
            deadline_satisfaction_pct: if req.dataset.workloads.is_empty() {
                0.0
            } else {
                n as f64 * 100.0 / req.dataset.workloads.len() as f64
            },
            energy_kwh: energy,
            facility_energy_kwh: facility,
            co2e_kg: co2 / 1000.0,
            water_l: water,
            mean_delay_hours: delay,
        },
        capacity_valid,
        provenance: req.dataset.provenance.clone(),
    }
}

/// Independently re-check placement windows, regional eligibility, uniqueness, and every resource calendar.
pub fn validate_schedule(data: &Dataset, assignments: &[Assignment]) -> bool {
    let mut seen = std::collections::HashSet::new();
    let mut used: HashMap<String, Vec<(u32, u32, u32)>> = data
        .regions
        .iter()
        .map(|r| (r.id.clone(), vec![(0, 0, 0); data.horizon_hours]))
        .collect();
    for item in assignments {
        if !seen.insert(item.workload_id.as_str()) {
            return false;
        }
        let Some(job) = data.workloads.iter().find(|j| j.id == item.workload_id) else {
            return false;
        };
        let Some(region) = data.regions.iter().find(|r| r.id == item.region_id) else {
            return false;
        };
        if !job.allowed_regions.is_empty() && !job.allowed_regions.contains(&region.id) {
            return false;
        }
        if item.start_hour < job.release_hour
            || item.finish_hour != item.start_hour + job.duration_hours
            || item.finish_hour > job.deadline_hour
            || item.finish_hour > data.horizon_hours
        {
            return false;
        }
        let calendar = used.get_mut(&region.id).unwrap();
        for resource in calendar
            .iter_mut()
            .take(item.finish_hour)
            .skip(item.start_hour)
        {
            resource.0 += job.cpu_cores;
            resource.1 += job.gpu_units;
            resource.2 += job.memory_gib;
            if resource.0 > region.cpu_cores
                || resource.1 > region.gpu_units
                || resource.2 > region.memory_gib
            {
                return false;
            }
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn greedily_moves_flexible_job_to_lower_impact_region_without_capacity_violation() {
        let data = Dataset {
            title: "test".into(),
            provenance: "synthetic test".into(),
            horizon_hours: 3,
            regions: vec![
                Region {
                    id: "a".into(),
                    name: "A".into(),
                    latitude: 0.0,
                    longitude: 0.0,
                    cpu_cores: 4,
                    gpu_units: 1,
                    memory_gib: 8,
                    pue: 1.2,
                    profiles: vec![0, 1, 2]
                        .into_iter()
                        .map(|hour| Profile {
                            hour,
                            co2e_g_per_kwh: 500.0,
                            water_l_per_kwh: 0.5,
                            renewable_share: 0.2,
                        })
                        .collect(),
                },
                Region {
                    id: "b".into(),
                    name: "B".into(),
                    latitude: 1.0,
                    longitude: 1.0,
                    cpu_cores: 4,
                    gpu_units: 1,
                    memory_gib: 8,
                    pue: 1.1,
                    profiles: vec![0, 1, 2]
                        .into_iter()
                        .map(|hour| Profile {
                            hour,
                            co2e_g_per_kwh: 100.0,
                            water_l_per_kwh: 0.2,
                            renewable_share: 0.8,
                        })
                        .collect(),
                },
            ],
            workloads: vec![Workload {
                id: "j".into(),
                name: "Job".into(),
                priority: 0,
                cpu_cores: 1,
                gpu_units: 0,
                memory_gib: 1,
                duration_hours: 1,
                release_hour: 0,
                deadline_hour: 3,
                energy_kwh_per_hour: 1.0,
                allowed_regions: vec![],
            }],
        };
        let result = schedule(&Request {
            dataset: data.clone(),
            policy: "carbon".into(),
            impact: "carbon".into(),
        });
        assert_eq!(result.assignments[0].region_id, "b");
        assert_eq!(result.metrics.scheduled, 1);
        assert!(result.capacity_valid);

        let temporal = schedule(&Request {
            dataset: data.clone(),
            policy: "carbon_temporal".into(),
            impact: "carbon".into(),
        });
        assert_eq!(temporal.assignments[0].region_id, "a");
        let spatial = schedule(&Request {
            dataset: data,
            policy: "carbon_spatial".into(),
            impact: "carbon".into(),
        });
        assert_eq!(spatial.assignments[0].region_id, "b");
        assert_eq!(spatial.assignments[0].start_hour, 0);
    }

    #[test]
    fn priority_policy_places_higher_priority_job_first_when_capacity_is_contended() {
        let mut data = Dataset {
            title: "priority test".into(),
            provenance: "synthetic unit test".into(),
            horizon_hours: 1,
            regions: vec![Region {
                id: "only".into(),
                name: "Only region".into(),
                latitude: 0.0,
                longitude: 0.0,
                cpu_cores: 1,
                gpu_units: 0,
                memory_gib: 1,
                pue: 1.0,
                profiles: vec![Profile {
                    hour: 0,
                    co2e_g_per_kwh: 100.0,
                    water_l_per_kwh: 0.1,
                    renewable_share: 0.5,
                }],
            }],
            workloads: vec![Workload {
                id: "a-low".into(),
                name: "Low priority".into(),
                priority: 1,
                cpu_cores: 1,
                gpu_units: 0,
                memory_gib: 1,
                duration_hours: 1,
                release_hour: 0,
                deadline_hour: 1,
                energy_kwh_per_hour: 1.0,
                allowed_regions: vec![],
            }],
        };
        let mut high = data.workloads[0].clone();
        high.id = "z-high".into();
        high.name = "High priority".into();
        high.priority = 5;
        data.workloads.push(high);
        let mut too_long = data.workloads[0].clone();
        too_long.id = "too-long".into();
        too_long.duration_hours = 2;
        data.workloads.push(too_long);

        let result = schedule(&Request {
            dataset: data,
            policy: "priority".into(),
            impact: "carbon".into(),
        });
        assert_eq!(result.assignments[0].workload_id, "z-high");
        assert_eq!(result.unscheduled_ids, vec!["a-low", "too-long"]);
        assert!(result.capacity_valid);
    }
}
