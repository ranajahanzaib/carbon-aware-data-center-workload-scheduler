# Environmental accounting

## Units and equations

For workload `j` with modeled IT energy rate `e_j` kWh per hour and duration `d_j`:

```text
IT electricity (kWh) = e_j × d_j
Facility electricity (kWh) = IT electricity × region PUE
Climate impact (g CO₂e) = Σ_hour facility electricity per hour × profile CO₂e intensity (g CO₂e/kWh)
Water (L) = Σ_hour facility electricity per hour × profile water intensity (L/kWh)
```

The dashboard displays climate impact in kg CO₂e and water in liters. The selected optimization indicator changes only the scheduling objective; both impact totals are calculated for the resulting assignments.

## Assumptions

- The fixture's time-indexed intensity values represent synthetic scenario inputs, not measured grid values.
- Workload IT energy rate is a fixed scenario assumption; it is not derived from telemetry or hardware counters.
- PUE is a fixed region-level multiplier and does not vary with utilization or time.
- Regional impact is treated as an average attributional profile; marginal emissions are not modeled.
- Workload execution is treated as divisible into hourly placement occupancy, but each job itself runs contiguously at one region.

## Excluded impacts and uncertainty

Embodied hardware impacts, cooling-water source characterization, network-transfer energy, transmission losses, storage, time-varying PUE, uncertainty intervals, and forecast error are not included. The water indicator is a scenario intensity, not a complete water-footprint LCA. No savings claim should be generalized from the fixture.
