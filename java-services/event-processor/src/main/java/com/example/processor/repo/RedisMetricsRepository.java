package com.example.processor.repo;

import io.lettuce.core.api.sync.RedisCommands;

public class RedisMetricsRepository implements MetricsRepository {
    private final RedisCommands<String, String> redis;
    private final String totalKey = "counters:total";
    private final String processedJavaKey = "counters:processed_java";
    private final String amountByTypePrefix = "amounts:";

    public RedisMetricsRepository(RedisCommands<String, String> redis) {
        this.redis = redis;
    }

    @Override
    public void incrTotal() {
        redis.incr(totalKey);
    }

    @Override
    public void incrProcessedJava() {
        redis.incr(processedJavaKey);
    }

    @Override
    public void incrAmountByType(String eventType, double amount) {
        String key = amountByTypePrefix + eventType;
        redis.incrbyfloat(key, amount);
    }
}
