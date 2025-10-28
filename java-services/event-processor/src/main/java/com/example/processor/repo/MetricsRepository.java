package com.example.processor.repo;

public interface MetricsRepository {
    void incrTotal();
    void incrProcessedJava();
    void incrAmountByType(String eventType, double amount);
}
