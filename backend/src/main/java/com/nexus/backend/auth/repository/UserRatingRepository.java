package com.nexus.backend.auth.repository;

import com.nexus.backend.user.entity.UserRating;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRatingRepository extends JpaRepository<UserRating, Long> {}
