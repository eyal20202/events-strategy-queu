package com.example.processor.strategy;

import com.example.processor.domain.Event;
import com.example.processor.repo.MetricsRepository;

public class AmountByTypeStrategy implements AggregationStrategy {
    @Override
    public void apply(Event event, MetricsRepository repository) {
        if (event.getAmount() > 0) {
            repository.incrAmountByType(event.getEventType(), event.getAmount());
        }
    }
}
