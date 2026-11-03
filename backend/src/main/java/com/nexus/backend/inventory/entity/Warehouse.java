package com.nexus.backend.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Bảng catalog.warehouse */
@Entity
@Table(name = "warehouse", schema = "catalog")
@Getter
@Setter
@NoArgsConstructor
public class Warehouse {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "warehouse_id")
    private Long warehouseId;

    @Column(name = "warehouse_name", nullable = false, length = 150)
    private String warehouseName;

    @Column(name = "warehouse_address", nullable = false, length = 255)
    private String warehouseAddress;

    @Column(name = "ghn_province", length = 100)
    private String ghnProvince;

    @Column(name = "ghn_district", length = 100)
    private String ghnDistrict;

    @Column(name = "ghn_ward", length = 100)
    private String ghnWard;

    @Column(name = "contact_phone", length = 20)
    private String contactPhone;
}
