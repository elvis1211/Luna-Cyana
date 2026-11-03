package com.nexus.backend.address.controller;

import com.nexus.backend.address.dto.request.AddressRequest;
import com.nexus.backend.address.dto.response.AddressIdResponse;
import com.nexus.backend.address.dto.response.AddressListResponse;
import com.nexus.backend.address.dto.response.AddressResponse;
import com.nexus.backend.address.dto.response.AddressSavedResponse;
import com.nexus.backend.address.service.AddressService;
import com.nexus.backend.common.security.AuthenticatedUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/user/addresses")
@Tag(name = "Address", description = "Sổ địa chỉ giao hàng của người mua")
public class AddressController {
    private final AddressService service;

    public AddressController(AddressService service) { this.service = service; }

    @GetMapping
    @Operation(summary = "Danh sách địa chỉ ACTIVE của tài khoản hiện tại (mặc định đứng đầu)")
    public AddressListResponse list(@AuthenticationPrincipal AuthenticatedUser user) {
        return new AddressListResponse(service.list(user.userId()));
    }

    @PostMapping
    @Operation(summary = "Thêm địa chỉ; địa chỉ đầu tiên tự động là mặc định")
    public ResponseEntity<AddressSavedResponse> create(@AuthenticationPrincipal AuthenticatedUser user,
                                                       @Valid @RequestBody AddressRequest request) {
        AddressResponse created = service.create(user.userId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(new AddressSavedResponse("Address created", created));
    }

    @GetMapping("/{addressId}")
    @Operation(summary = "Chi tiết một địa chỉ")
    public AddressResponse get(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String addressId) {
        return service.get(user.userId(), addressId);
    }

    @PutMapping("/{addressId}")
    @Operation(summary = "Sửa địa chỉ")
    public AddressSavedResponse update(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String addressId,
                                       @Valid @RequestBody AddressRequest request) {
        return new AddressSavedResponse("Address updated", service.update(user.userId(), addressId, request));
    }

    @PatchMapping("/{addressId}/default")
    @Operation(summary = "Đặt địa chỉ làm mặc định (tự bỏ mặc định cũ)")
    public AddressIdResponse setDefault(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String addressId) {
        return new AddressIdResponse("Default address updated", service.setDefault(user.userId(), addressId));
    }

    @DeleteMapping("/{addressId}")
    @Operation(summary = "Xoá mềm địa chỉ; nếu là địa chỉ mặc định thì địa chỉ mới nhất còn lại thành mặc định")
    public AddressIdResponse delete(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable String addressId) {
        return new AddressIdResponse("Address deleted", service.delete(user.userId(), addressId));
    }
}
