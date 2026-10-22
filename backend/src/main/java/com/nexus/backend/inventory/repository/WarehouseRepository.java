package com.nexus.backend.inventory.repository;

import com.nexus.backend.inventory.entity.Warehouse;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WarehouseRepository extends JpaRepository<Warehouse, Long> {

    /** Kho mặc định = kho có id nhỏ nhất. */
    Optional<Warehouse> findFirstByOrderByWarehouseIdAsc();
}
