package com.nexus.backend.common.config;

import com.nexus.backend.common.security.AuthenticatedUser;
import com.nexus.backend.inventory.repository.InventoryRepository;
import com.nexus.backend.product.enums.ReviewStatus;
import com.nexus.backend.product.repository.ProductImageRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.resource.PathResourceResolver;
import org.springframework.web.servlet.resource.ResourceResolverChain;
import org.springframework.web.util.UriUtils;

@Component
public class ProductImageResourceResolver extends PathResourceResolver {
    private static final Pattern UPLOADED_PRODUCT_IMAGE = Pattern.compile("product-[0-9]+-.*",
            Pattern.CASE_INSENSITIVE);

    private final ProductImageRepository images;
    private final InventoryRepository inventory;
    private final String imageUrlPath;
    private final Path imageRoot;

    public ProductImageResourceResolver(ProductImageRepository images, InventoryRepository inventory,
                                        StorageProperties storage) {
        this.images = images;
        this.inventory = inventory;
        this.imageUrlPath = storage.imageUrlPath();
        this.imageRoot = Path.of(storage.imageDir()).toAbsolutePath().normalize();
    }

    @Override
    protected Resource resolveResourceInternal(HttpServletRequest request, String requestPath,
                                               List<? extends Resource> locations, ResourceResolverChain chain) {
        Resource resource = super.resolveResourceInternal(request, requestPath, locations, chain);
        return resource != null && canRead(resource) ? resource : null;
    }

    private boolean canRead(Resource resource) {
        String relativePath;
        try {
            Path file = Path.of(resource.getURI()).toAbsolutePath().normalize();
            if (!file.startsWith(imageRoot)) {
                return false;
            }
            relativePath = imageRoot.relativize(file).toString().replace('\\', '/');
        } catch (IOException | IllegalArgumentException ex) {
            return false;
        }
        // Match the path independent of the hostname used when the image was uploaded.
        String path = imageUrlPath + "/" + relativePath;
        String encodedPath = UriUtils.encodePath(path, StandardCharsets.UTF_8);
        var products = images.findProductsByStoredImagePath(pathSuffix(path), pathSuffix(encodedPath));
        if (products.isEmpty()) {
            if (!UPLOADED_PRODUCT_IMAGE.matcher(resource.getFilename()).matches()) {
                return true; // ảnh dùng chung / ảnh đại diện
            }
            // Ảnh mới của yêu cầu sửa đang chờ duyệt: chỉ chủ sản phẩm và người duyệt đang giữ task đó xem được.
            // Ảnh product-* không thuộc sản phẩm hay yêu cầu sửa nào thì không phục vụ.
            return canReadPendingRevisionImage(pathSuffix(path), pathSuffix(encodedPath));
        }
        if (products.stream().anyMatch(product -> ReviewStatus.APPROVED.name().equals(product.getReviewStatus()))) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedUser user)) {
            return false;
        }
        boolean canReview = auth.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PRODUCT.REVIEW"));
        return products.stream().anyMatch(product ->
                inventory.existsByUserUserIdAndProductProductId(user.userId(), product.getProductId())
                || (canReview && images.hasActiveProductReviewLease(user.userId(), product.getProductId())));
    }

    private boolean canReadPendingRevisionImage(String suffix, String encodedSuffix) {
        var revisions = images.findPendingRevisionsByImagePath(suffix, encodedSuffix);
        if (revisions.isEmpty()) {
            return false;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof AuthenticatedUser user)) {
            return false;
        }
        boolean canReview = auth.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("PRODUCT.REVIEW"));
        for (Object[] r : revisions) {
            long revisionId = ((Number) r[0]).longValue();
            long productId = ((Number) r[1]).longValue();
            if (inventory.existsByUserUserIdAndProductProductId(user.userId(), productId)
                    || (canReview && images.hasActiveRevisionReviewLease(user.userId(), revisionId))) {
                return true;
            }
        }
        return false;
    }

    private static String pathSuffix(String path) {
        return "%" + path.toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
}
