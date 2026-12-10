package com.hotel.modules.guests;

import com.hotel.common.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
@Entity
@Table(name = "guests")
public class Guest extends BaseEntity {

    @Column(name = "hotel_id", nullable = false)
    private Long hotelId;

    @Column(name = "first_name", nullable = false)
    private String firstName;

    @Column(name = "last_name", nullable = false)
    private String lastName;

    private String email;
    private String phone;
    private String country;
    private String address;

    @Column(name = "id_document_type")
    private String idDocumentType;

    @Column(name = "id_document_number")
    private String idDocumentNumber;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    private String notes;
    private String preferences;
}
