package com.nexus.backend.user.entity;

import java.math.BigDecimal;
import java.time.LocalDate;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.DynamicInsert;

/** Bảng identity.users */
@Entity
@Table(name = "users", schema = "identity")
@DynamicInsert
@Getter
@Setter
@NoArgsConstructor
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "user_id")
    private Long userId;

    @Column(name = "user_name", nullable = false, unique = true, length = 100)
    private String userName;

    @Column(name = "password", nullable = false, length = 255)
    private String password;

    @Column(name = "gender", length = 10)
    private String gender;

    @Column(name = "user_mail", nullable = false, unique = true, length = 255)
    private String userMail;

    @Column(name = "rating", nullable = false, precision = 3, scale = 2)
    private BigDecimal rating;

    @Column(name = "phone_number", length = 20)
    private String phoneNumber;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    /** Đã xác thực email bằng OTP chưa. Chưa xác thực thì không đăng nhập được (403). */
    @Column(name = "is_verified", nullable = false)
    private boolean verified;

    /** Tài khoản bị khoá bởi quản trị. Bị khoá thì không đăng nhập được (403). */
    @Column(name = "is_locked", nullable = false)
    private boolean locked;
}
