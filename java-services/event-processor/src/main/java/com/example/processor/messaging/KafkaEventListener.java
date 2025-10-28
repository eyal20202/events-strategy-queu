package com.example.processor.messaging;

import com.example.processor.domain.Event;
import com.example.processor.domain.EventFactory;
import com.example.processor.service.EventAggregationService;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

@Component
public class KafkaEventListener {
    private static final Logger logger = LoggerFactory.getLogger(KafkaEventListener.class);

    private final EventFactory eventFactory;
    private final EventAggregationService aggregationService;

    public KafkaEventListener(EventFactory eventFactory, EventAggregationService aggregationService) {
        this.eventFactory = eventFactory;
        this.aggregationService = aggregationService;
    }

    @KafkaListener(topics = "${app.topic}")
    public void handle(ConsumerRecord<String, String> record) {
        try {
            String payload = record.value();
            if (payload == null || payload.trim().isEmpty()) {
                logger.warn("Received empty payload, skipping");
                return;
            }

            Event event = eventFactory.fromJson(payload);
            logger.info("Processing event: {}", event);

            aggregationService.processEvent(event);

        } catch (Exception e) {
            logger.error("Error processing Kafka message: {}", record.value(), e);
            // In a real application, you might want to send to a dead letter topic
            throw new RuntimeException("Failed to process event", e);
        }
    }
}
