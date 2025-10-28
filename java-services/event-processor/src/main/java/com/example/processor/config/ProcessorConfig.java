package com.example.processor.config;

import com.example.processor.domain.EventFactory;
import com.example.processor.messaging.KafkaEventListener;
import com.example.processor.repo.MetricsRepository;
import com.example.processor.repo.RedisMetricsRepository;
import com.example.processor.service.EventAggregationService;
import com.example.processor.strategy.AggregationStrategy;
import com.example.processor.strategy.CompositeAggregationStrategy;
import com.example.processor.strategy.TotalCountStrategy;
import io.lettuce.core.RedisClient;
import io.lettuce.core.api.sync.RedisCommands;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

@Configuration
public class ProcessorConfig {

    @Value("${app.redis.host}")
    private String redisHost;

    @Value("${app.redis.port}")
    private int redisPort;

    @Bean
    public RedisCommands<String, String> redisCommands() {
        String url = String.format("redis://%s:%d", redisHost, redisPort);
        return RedisClient.create(url).connect().sync();
    }

    @Bean
    public MetricsRepository metricsRepository(RedisCommands<String, String> redisCommands) {
        return new RedisMetricsRepository(redisCommands);
    }

    @Bean
    public EventFactory eventFactory() {
        return new EventFactory();
    }

    @Bean
    public AggregationStrategy aggregationStrategy() {
        // Composite strategy that combines multiple aggregation strategies
        return new CompositeAggregationStrategy(List.of(
            new TotalCountStrategy()
            // Can add more strategies here as needed
        ));
    }

    @Bean
    public EventAggregationService eventAggregationService(
            AggregationStrategy aggregationStrategy,
            MetricsRepository metricsRepository) {
        return new EventAggregationService(aggregationStrategy, metricsRepository);
    }

    @Bean
    public KafkaEventListener kafkaEventListener(
            EventFactory eventFactory,
            EventAggregationService eventAggregationService) {
        return new KafkaEventListener(eventFactory, eventAggregationService);
    }
}
