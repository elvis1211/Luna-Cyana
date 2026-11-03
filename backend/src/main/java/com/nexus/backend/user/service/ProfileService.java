package com.nexus.backend.user.service;

import com.nexus.backend.auth.repository.ProfileRepository;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.auth.repository.UserRatingRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.user.entity.Profile;
import com.nexus.backend.user.entity.User;
import com.nexus.backend.user.entity.UserAddress;
import com.nexus.backend.user.dto.ProfileResponse;
import com.nexus.backend.user.dto.UpdateProfileRequest;
import com.nexus.backend.user.repository.UserAddressRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileService {
    private final UserRepository userRepository;
    private final ProfileRepository profileRepository;
    private final UserAddressRepository addressRepository;
    private final UserRatingRepository ratingRepository;

    public ProfileService(UserRepository userRepository, ProfileRepository profileRepository,
                          UserAddressRepository addressRepository, UserRatingRepository ratingRepository) {
        this.userRepository = userRepository;
        this.profileRepository = profileRepository;
        this.addressRepository = addressRepository;
        this.ratingRepository = ratingRepository;
    }

    @Transactional(readOnly = true)
    public ProfileResponse get(Long userId) {
        User user = findUser(userId);
        Profile profile = profileRepository.findByUser_UserId(userId).orElse(null);
        ProfileResponse.Address address = addressRepository
                .findFirstByUser_UserIdAndIsDefaultTrueAndStatusOrderByAddressIdDesc(userId, "ACTIVE")
                .or(() -> addressRepository.findFirstByUser_UserIdAndStatusOrderByAddressIdDesc(userId, "ACTIVE"))
                .map(this::toAddress).orElse(null);
        Integer reviewCount = ratingRepository.findById(userId).map(rating -> rating.getReviewCount()).orElse(0);
        return new ProfileResponse(userId, user.getUserName(),
                profile != null ? profile.getFullName() : user.getUserName(), user.getUserMail(),
                user.isVerified(), user.getPhoneNumber(),
                profile != null && profile.getGender() != null ? profile.getGender() : user.getGender(),
                profile != null && profile.getDateOfBirth() != null ? profile.getDateOfBirth() : user.getDateOfBirth(),
                profile != null ? profile.getAvatarUrl() : null,
                userRepository.findRoleNamesByUserId(userId), user.getRating(), reviewCount, address);
    }

    @Transactional
    public ProfileResponse update(Long userId, UpdateProfileRequest request) {
        User user = findUser(userId);
        Profile profile = profileRepository.findByUser_UserId(userId).orElseGet(() -> {
            Profile created = new Profile();
            created.setUser(user);
            return created;
        });
        profile.setFullName(request.fullName().trim());
        profile.setPhoneNumber(request.phoneNumber().trim());
        profile.setGender(request.gender());
        profile.setDateOfBirth(request.dateOfBirth());
        profileRepository.save(profile);

        // Keep legacy account columns in sync; credentials, email and role remain immutable here.
        user.setPhoneNumber(request.phoneNumber().trim());
        user.setGender(request.gender());
        user.setDateOfBirth(request.dateOfBirth());

        return get(userId);
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> ApiException.unauthorized("Not authenticated"));
    }

    private ProfileResponse.Address toAddress(UserAddress a) {
        return new ProfileResponse.Address(a.getAddressId(), a.getReceiverName(), a.getReceiverPhone(),
                a.getProvince(), a.getDistrict(), a.getWard(), a.getStreetDetail(), a.getAddressType(), a.getIsDefault());
    }
}
