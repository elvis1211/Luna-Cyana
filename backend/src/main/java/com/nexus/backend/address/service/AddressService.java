package com.nexus.backend.address.service;

import com.nexus.backend.address.dto.request.AddressRequest;
import com.nexus.backend.address.dto.response.AddressResponse;
import com.nexus.backend.auth.repository.UserRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.user.entity.UserAddress;
import com.nexus.backend.user.repository.UserAddressRepository;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Sổ địa chỉ của Buyer (identity.user_address, status ACTIVE/INACTIVE).
 * Quy tắc: mỗi user có tối đa MAX_ADDRESSES địa chỉ ACTIVE và đúng 1 địa chỉ mặc định nếu còn địa chỉ.
 * Các thao tác ghi khoá theo user (advisory lock) để hai request song song không phá quy tắc này.
 */
@Service
public class AddressService {
    public static final String ACTIVE = "ACTIVE";
    public static final String INACTIVE = "INACTIVE";
    public static final int MAX_ADDRESSES = 10;
    private static final long LOCK_NAMESPACE = 0x5ADD000000000000L;

    private final UserAddressRepository repository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbc;

    public AddressService(UserAddressRepository repository, UserRepository userRepository, JdbcTemplate jdbc) {
        this.repository = repository;
        this.userRepository = userRepository;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<AddressResponse> list(Long userId) {
        return repository.findAllByUser_UserIdAndStatusOrderByIsDefaultDescAddressIdAsc(userId, ACTIVE)
                .stream().map(AddressResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public AddressResponse get(Long userId, String publicId) {
        return AddressResponse.from(owned(userId, publicId));
    }

    @Transactional
    public AddressResponse create(Long userId, AddressRequest request) {
        lock(userId);
        long count = repository.countByUser_UserIdAndStatus(userId, ACTIVE);
        if (count >= MAX_ADDRESSES) {
            throw new ApiException(HttpStatus.CONFLICT, "Address limit reached");
        }
        UserAddress address = new UserAddress();
        address.setUser(userRepository.getReferenceById(userId));
        apply(address, request);
        boolean makeDefault = count == 0 || Boolean.TRUE.equals(request.isDefault());
        if (makeDefault) {
            repository.clearDefaults(userId, 0L);
        }
        address.setIsDefault(makeDefault);
        address.setStatus(ACTIVE);
        return AddressResponse.from(repository.save(address));
    }

    @Transactional
    public AddressResponse update(Long userId, String publicId, AddressRequest request) {
        lock(userId);
        UserAddress address = owned(userId, publicId);
        apply(address, request);
        if (Boolean.TRUE.equals(request.isDefault()) && !Boolean.TRUE.equals(address.getIsDefault())) {
            repository.clearDefaults(userId, address.getAddressId());
            address.setIsDefault(true);
        }
        return AddressResponse.from(repository.save(address));
    }

    @Transactional
    public String setDefault(Long userId, String publicId) {
        lock(userId);
        UserAddress address = owned(userId, publicId);
        if (!Boolean.TRUE.equals(address.getIsDefault())) {
            repository.clearDefaults(userId, address.getAddressId());
            address.setIsDefault(true);
            repository.save(address);
        }
        return PublicId.format(PublicId.ADDRESS, address.getAddressId());
    }

    /** Xoá mềm. Nếu xoá địa chỉ mặc định, địa chỉ ACTIVE mới nhất còn lại được chuyển thành mặc định. */
    @Transactional
    public String delete(Long userId, String publicId) {
        lock(userId);
        UserAddress address = owned(userId, publicId);
        boolean wasDefault = Boolean.TRUE.equals(address.getIsDefault());
        address.setStatus(INACTIVE);
        address.setIsDefault(false);
        repository.saveAndFlush(address);
        if (wasDefault) {
            repository.findFirstByUser_UserIdAndStatusOrderByAddressIdDesc(userId, ACTIVE)
                    .ifPresent(next -> next.setIsDefault(true));
        }
        return PublicId.format(PublicId.ADDRESS, address.getAddressId());
    }

    private UserAddress owned(Long userId, String publicId) {
        Long id = PublicId.parse(PublicId.ADDRESS, publicId);
        UserAddress address = id == null ? null : repository.findById(id).orElse(null);
        if (address == null) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Address not found");
        }
        if (!address.getUser().getUserId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Address does not belong to the current user");
        }
        if (!ACTIVE.equals(address.getStatus())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Address not found");
        }
        return address;
    }

    private void apply(UserAddress address, AddressRequest r) {
        address.setReceiverName(r.receiverName().trim());
        address.setReceiverPhone(r.receiverPhone().trim());
        address.setProvince(r.province().trim());
        address.setDistrict(r.district().trim());
        address.setWard(r.ward().trim());
        address.setStreetDetail(r.streetDetail().trim());
        address.setAddressType(r.addressType() == null || r.addressType().isBlank() ? null : r.addressType().trim());
    }

    /** Khoá advisory theo user, tự nhả khi transaction kết thúc. */
    private void lock(Long userId) {
        jdbc.queryForList("select pg_advisory_xact_lock(?)", LOCK_NAMESPACE ^ userId);
    }
}
