package com.example.processor.domain;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.UUID;

public class EventFactory {
    private static final ObjectMapper objectMapper = new ObjectMapper();

    /**
     * Factory method to create Event from JSON string
     */
    public static Event fromJson(String json) throws IOException {
        Event event = objectMapper.readValue(json, Event.class);

        // If eventId is missing, generate one
        if (event.getEventId() == null || event.getEventId().trim().isEmpty()) {
            event.setEventId(UUID.randomUUID().toString());
        }

        return event;
    }

    /**
     * Factory method to create a new Event with validation
     */
    public static Event create(String eventType, String customerId, double amount) {
        return new Event(UUID.randomUUID().toString(), eventType, customerId, amount);
    }

    /**
     * Factory method to create a new Event with all fields
     */
    public static Event create(String eventId, String eventType, String customerId, double amount) {
        return new Event(eventId, eventType, customerId, amount);
    }
}
