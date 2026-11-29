# Energy model

The demonstration assigns each workload a fixed synthetic IT energy rate in kWh per execution hour. The modeled energy for a completed job is this rate multiplied by its duration. Facility electricity is calculated using the destination region's fixed power usage effectiveness (PUE):

```text
E_IT = modeled IT rate × duration
E_facility = E_IT × PUE
```

Impact calculations use each occupied hour's profile. PUE currently scales environmental accounting; it does not affect resource capacity or workload energy demand. Energy rates and PUE values are constructed scenario inputs, not measured telemetry or equipment specifications.

The model omits utilization-dependent server power, idle power allocation, cooling curves, network and storage energy, transmission losses, and hardware embodied energy. It should be treated as an educational scheduling model, not a facility energy forecast.
