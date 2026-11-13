package com.nexus.backend.product;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.nexus.backend.common.config.StorageProperties;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.entity.ProductImage;
import com.nexus.backend.product.repository.ProductImageRepository;
import com.nexus.backend.product.repository.ProductRepository;
import com.nexus.backend.product.service.impl.ProductImageServiceImpl;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ProductSubmitImagesTest {
    @TempDir
    Path directory;

    @Test
    void thirdImageMustBeVerifiableInNexusStorage() throws Exception {
        long productId = 42L;
        var repository = mock(ProductImageRepository.class);
        var storage = new StorageProperties(directory.toString(), "/images", "http://localhost:5000");
        var service = new ProductImageServiceImpl(mock(ProductRepository.class), repository,
                mock(InventoryRepository.class), storage);
        byte[] jpegHeader = {(byte) 0xff, (byte) 0xd8, (byte) 0xff};
        for (String filename : List.of("first.jpg", "second.jpg", "third.jpg")) {
            Files.write(directory.resolve(filename), jpegHeader);
        }
        ProductImage first = image(storage.imageUrl("first.jpg"));
        ProductImage second = image("/images/second.jpg");
        when(repository.findByProductIds(List.of(productId))).thenReturn(
                List.of(first, second, image("https://example.test/images/third.jpg")))
                .thenReturn(List.of(first, second, image(storage.imageUrl("third.jpg"))));

        assertEquals(List.of("Images must be uploaded to Nexus before submission"),
                service.checkImagesForSubmit(productId));
        assertTrue(service.checkImagesForSubmit(productId).isEmpty());
    }

    private static ProductImage image(String url) {
        ProductImage image = new ProductImage();
        image.setImageUrl(url);
        return image;
    }
}
