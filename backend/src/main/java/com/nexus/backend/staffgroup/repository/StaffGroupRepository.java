package com.nexus.backend.staffgroup.repository;

import com.nexus.backend.staffgroup.entity.StaffGroup;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StaffGroupRepository extends JpaRepository<StaffGroup, String> {
}
