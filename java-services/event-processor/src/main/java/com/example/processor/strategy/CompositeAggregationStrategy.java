package com.example.processor.strategy;

import com.example.processor.domain.Event;
import com.example.processor.repo.MetricsRepository;
import java.util.List;

public class CompositeAggregationStrategy implements AggregationStrategy {
    private final List<AggregationStrategy> strategies;

    public CompositeAggregationStrategy(List<AggregationStrategy> strategies) {
        this.strategies = List.copyOf(strategies);
    }

    @Override
    public void apply(Event event, MetricsRepository repository) {
        for (AggregationStrategy strategy : strategies) {
            strategy.apply(event, repository);
        }
    }
}
