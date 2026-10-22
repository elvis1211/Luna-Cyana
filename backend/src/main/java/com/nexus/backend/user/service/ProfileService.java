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
import org.springframework.http.HttpStatus;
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

        if (hasAnyAddressField(request)) {
            if (!hasCompleteAddress(request)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Provide all address fields to save an address");
            }
            UserAddress address = addressRepository
                    .findFirstByUser_UserIdAndIsDefaultTrueAndStatusOrderByAddressIdDesc(userId, "ACTIVE")
                    .or(() -> addressRepository.findFirstByUser_UserIdAndStatusOrderByAddressIdDesc(userId, "ACTIVE"))
                    .orElseGet(() -> {
                        UserAddress created = new UserAddress();
                        created.setUser(user);
                        created.setIsDefault(true);
                        created.setStatus("ACTIVE");
                        return created;
                    });
            address.setReceiverName(request.receiverName().trim());
            address.setReceiverPhone(request.receiverPhone().trim());
            address.setProvince(request.province().trim());
            address.setDistrict(request.district().trim());
            address.setWard(request.ward().trim());
            address.setStreetDetail(request.streetDetail().trim());
            address.setAddressType(blankToNull(request.addressType()));
            boolean isDefault = request.isDefault() == null || request.isDefault();
            addressRepository.findAllByUser_UserIdAndIsDefaultTrueAndStatus(userId, "ACTIVE")
                    .forEach(existing -> existing.setIsDefault(false));
            address.setIsDefault(isDefault);
            address.setStatus("ACTIVE");
            addressRepository.save(address);
        }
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

    private boolean hasAnyAddressField(UpdateProfileRequest r) {
        return r.receiverName() != null || r.receiverPhone() != null || r.province() != null
                || r.district() != null || r.ward() != null || r.streetDetail() != null
                || r.addressType() != null || r.isDefault() != null;
    }

    private boolean hasCompleteAddress(UpdateProfileRequest r) {
        return nonBlank(r.receiverName()) && nonBlank(r.receiverPhone()) && nonBlank(r.province())
                && nonBlank(r.district()) && nonBlank(r.ward()) && nonBlank(r.streetDetail());
    }

    private boolean nonBlank(String value) { return value != null && !value.isBlank(); }
    private String blankToNull(String value) { return value == null || value.isBlank() ? null : value.trim(); }
}
