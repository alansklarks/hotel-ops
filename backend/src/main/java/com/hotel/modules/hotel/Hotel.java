package com.hotel.modules.hotel;

import com.hotel.common.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

@Getter
@Setter
@Entity
@Table(name = "hotels")
public class Hotel extends BaseEntity {

    @Column(nullable = false)
    private String name;

    private String address;
    private String phone;
    private String email;

    @Column(nullable = false)
    private String timezone = "UTC";

    @Column(nullable = false)
    private String currency = "USD";

    @Column(name = "tax_rate", nullable = false, precision = 19, scale = 2)
    private BigDecimal taxRate = BigDecimal.ZERO;
}
