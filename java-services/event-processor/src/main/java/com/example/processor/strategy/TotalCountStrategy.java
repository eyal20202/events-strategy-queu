package com.example.processor.strategy;

import com.example.processor.domain.Event;
import com.example.processor.repo.MetricsRepository;

public class TotalCountStrategy implements AggregationStrategy {
    @Override
    public void apply(Event event, MetricsRepository repository) {
        repository.incrTotal();
    }
}
