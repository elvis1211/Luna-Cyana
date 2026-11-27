package com.nexus.backend.product.service;

import com.nexus.backend.common.exception.ApiException;
import com.nexus.backend.product.entity.Product;
import org.springframework.http.HttpStatus;

/** Actual packed measurements of one sellable unit, in grams and centimetres. */
public record PackedMeasurements(Integer weightGrams,Integer lengthCm,Integer widthCm,Integer heightCm) {
    public static PackedMeasurements of(Product product) {
        return product==null ? new PackedMeasurements(null,null,null,null) : new PackedMeasurements(
                product.getShippingWeightGrams(),product.getShippingLengthCm(),product.getShippingWidthCm(),product.getShippingHeightCm());
    }
    public static PackedMeasurements merge(Product product,Integer weight,Integer length,Integer width,Integer height) {
        var current=of(product);
        var next=new PackedMeasurements(weight==null?current.weightGrams:weight,length==null?current.lengthCm:length,
                width==null?current.widthCm:width,height==null?current.heightCm:height);
        if (weight!=null || length!=null || width!=null || height!=null) next.requireComplete();
        return next;
    }
    public boolean complete() {
        return weightGrams!=null && weightGrams>0 && weightGrams<=50000 && lengthCm!=null && lengthCm>0 && lengthCm<=200
                && widthCm!=null && widthCm>0 && widthCm<=200 && heightCm!=null && heightCm>0 && heightCm<=200;
    }
    public void requireComplete() {
        if (!complete()) throw new ApiException(HttpStatus.BAD_REQUEST,
                "Vui lòng khai đủ khối lượng đóng gói (1–50.000 g) và dài, rộng, cao (1–200 cm) thực tế cho một sản phẩm.");
    }
    public void apply(Product product) {
        product.setShippingWeightGrams(weightGrams); product.setShippingLengthCm(lengthCm);
        product.setShippingWidthCm(widthCm); product.setShippingHeightCm(heightCm);
    }
}
