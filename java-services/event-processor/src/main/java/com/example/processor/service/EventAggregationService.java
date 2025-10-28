package com.example.processor.service;

import com.example.processor.domain.Event;
import com.example.processor.repo.MetricsRepository;
import com.example.processor.strategy.AggregationStrategy;

public class EventAggregationService {
    private final AggregationStrategy strategy;
    private final MetricsRepository repository;

    public EventAggregationService(AggregationStrategy strategy, MetricsRepository repository) {
        this.strategy = strategy;
        this.repository = repository;
    }

    public void processEvent(Event event) {
        if (event == null) {
            throw new IllegalArgumentException("Event cannot be null");
        }

        // Apply the aggregation strategy
        strategy.apply(event, repository);

        // Mark as processed by Java processor
        repository.incrProcessedJava();
    }
}
