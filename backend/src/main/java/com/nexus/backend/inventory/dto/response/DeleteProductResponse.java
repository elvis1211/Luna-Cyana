package com.nexus.backend.inventory.dto.response;

/** Body 200 của DELETE /product/{productId}: { message, productId }. */
public record DeleteProductResponse(String message, String productId) {
}
