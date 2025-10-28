package com.example.processor.strategy;

import com.example.processor.domain.Event;
import com.example.processor.repo.MetricsRepository;

public interface AggregationStrategy {
    void apply(Event event, MetricsRepository repository);
}
