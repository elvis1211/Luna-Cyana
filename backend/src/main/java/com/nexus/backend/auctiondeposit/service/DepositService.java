package com.nexus.backend.auctiondeposit.service;

import com.nexus.backend.auctiondeposit.dto.response.DepositRequirementResponse;
import com.nexus.backend.auctiondeposit.dto.response.RegisterDepositResponse;

public interface DepositService {

    /** Kết quả đăng ký: created = true -> HTTP 201 (vừa khoá cọc), false -> HTTP 200 (đã đăng ký từ trước). */
    record RegisterResult(RegisterDepositResponse body, boolean created) {
    }

    /** Số tiền cọc yêu cầu, số dư khả dụng của ví và user đã đăng ký auction này chưa. */
    DepositRequirementResponse requirement(Long userId, String auctionPublicId);

    /** Khoá cọc để được vào phòng đấu giá: balance -> held_balance, auction_deposit chuyển LOCKED. */
    RegisterResult register(Long userId, String auctionPublicId);
}
