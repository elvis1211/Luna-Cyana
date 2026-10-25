package com.nexus.backend.watchlist.service.impl;

import com.nexus.backend.auction.repository.AuctionRepository;
import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.common.util.PublicId;
import com.nexus.backend.watchlist.dto.WatchlistMutationResponse;
import com.nexus.backend.watchlist.service.WatchlistService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WatchlistServiceImpl implements WatchlistService {

    private final AuctionRepository auctionRepository;

    public WatchlistServiceImpl(AuctionRepository auctionRepository) {
        this.auctionRepository = auctionRepository;
    }

    @Override
    @Transactional
    public AddResult add(Long userId, String auctionId) {
        Long id = parse(auctionId);
        boolean visible = auctionRepository.findById(id)
                .filter(a -> !"DRAFT".equals(a.getStatus())) // bản nháp của seller không hiển thị cho người mua
                .isPresent();
        if (!visible) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction not found");
        }
        boolean added = auctionRepository.addToWatchlist(userId, id) > 0;
        return new AddResult(added,
                new WatchlistMutationResponse(added ? "Added to watchlist" : "Already in watchlist", PublicId.format(PublicId.AUCTION, id)));
    }

    @Override
    @Transactional
    public WatchlistMutationResponse remove(Long userId, String auctionId) {
        Long id = parse(auctionId);
        if (auctionRepository.removeFromWatchlist(userId, id) == 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Auction is not in watchlist");
        }
        return new WatchlistMutationResponse("Removed from watchlist", PublicId.format(PublicId.AUCTION, id));
    }

    private static Long parse(String auctionId) {
        Long id = PublicId.parse(PublicId.AUCTION, auctionId);
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid input data");
        }
        return id;
    }
}
