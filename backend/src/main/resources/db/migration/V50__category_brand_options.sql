-- Thương hiệu / xuất xứ cho từng danh mục: Seller chỉ chọn 1 trong 5 lựa chọn phổ biến, ngoài danh sách thì chọn "Khác"
-- (không còn nhập tự do). Danh sách lưu trong DB để đổi được mà không sửa code.
-- Ghép theo tên danh mục (không theo category_id) để chạy đúng trên mọi máy; danh mục không tồn tại thì bỏ qua.
CREATE TABLE catalog.category_brand (
    category_brand_id BIGSERIAL    PRIMARY KEY,
    category_id       BIGINT       NOT NULL REFERENCES catalog.category (category_id),
    brand_name        VARCHAR(100) NOT NULL,
    display_order     INT          NOT NULL,
    CONSTRAINT uq_category_brand UNIQUE (category_id, brand_name)
);

INSERT INTO catalog.category_brand (category_id, brand_name, display_order)
SELECT c.category_id, v.brand_name, v.display_order
FROM (VALUES
    ('Đồng hồ', 'Rolex', 1), ('Đồng hồ', 'Patek Philippe', 2), ('Đồng hồ', 'Audemars Piguet', 3), ('Đồng hồ', 'Omega', 4), ('Đồng hồ', 'Seiko', 5),
    ('Túi xách hàng hiệu', 'Hermès', 1), ('Túi xách hàng hiệu', 'Chanel', 2), ('Túi xách hàng hiệu', 'Louis Vuitton', 3), ('Túi xách hàng hiệu', 'Dior', 4), ('Túi xách hàng hiệu', 'Gucci', 5),
    ('Trang sức & đá quý', 'Cartier', 1), ('Trang sức & đá quý', 'Tiffany & Co.', 2), ('Trang sức & đá quý', 'Van Cleef & Arpels', 3), ('Trang sức & đá quý', 'Bvlgari', 4), ('Trang sức & đá quý', 'PNJ', 5),
    ('Sneakers', 'Nike', 1), ('Sneakers', 'Jordan', 2), ('Sneakers', 'Adidas', 3), ('Sneakers', 'New Balance', 4), ('Sneakers', 'Converse', 5),
    ('Trading Card', 'Pokémon', 1), ('Trading Card', 'Yu-Gi-Oh!', 2), ('Trading Card', 'Magic: The Gathering', 3), ('Trading Card', 'One Piece Card Game', 4), ('Trading Card', 'Panini', 5),
    ('Figure & mô hình', 'Bandai', 1), ('Figure & mô hình', 'Good Smile Company', 2), ('Figure & mô hình', 'Hot Toys', 3), ('Figure & mô hình', 'Kotobukiya', 4), ('Figure & mô hình', 'Pop Mart', 5),
    ('LEGO sưu tầm', 'LEGO Star Wars', 1), ('LEGO sưu tầm', 'LEGO Technic', 2), ('LEGO sưu tầm', 'LEGO Icons', 3), ('LEGO sưu tầm', 'LEGO Ideas', 4), ('LEGO sưu tầm', 'LEGO Harry Potter', 5),
    ('Đồ cổ', 'Gốm Chu Đậu', 1), ('Đồ cổ', 'Gốm Bát Tràng', 2), ('Đồ cổ', 'Gốm Biên Hòa', 3), ('Đồ cổ', 'Sứ Cảnh Đức Trấn', 4), ('Đồ cổ', 'Sứ Imari (Nhật Bản)', 5),
    ('Tranh nghệ thuật', 'Sơn mài', 1), ('Tranh nghệ thuật', 'Sơn dầu', 2), ('Tranh nghệ thuật', 'Tranh lụa', 3), ('Tranh nghệ thuật', 'Acrylic', 4), ('Tranh nghệ thuật', 'Màu nước', 5),
    ('Máy ảnh & ống kính', 'Canon', 1), ('Máy ảnh & ống kính', 'Sony', 2), ('Máy ảnh & ống kính', 'Nikon', 3), ('Máy ảnh & ống kính', 'Fujifilm', 4), ('Máy ảnh & ống kính', 'Leica', 5),
    ('Nhạc cụ', 'Yamaha', 1), ('Nhạc cụ', 'Fender', 2), ('Nhạc cụ', 'Gibson', 3), ('Nhạc cụ', 'Roland', 4), ('Nhạc cụ', 'Taylor', 5),
    ('Điện thoại', 'Apple', 1), ('Điện thoại', 'Samsung', 2), ('Điện thoại', 'Xiaomi', 3), ('Điện thoại', 'OPPO', 4), ('Điện thoại', 'Google', 5),
    ('Laptop', 'Apple', 1), ('Laptop', 'Dell', 2), ('Laptop', 'Lenovo', 3), ('Laptop', 'ASUS', 4), ('Laptop', 'HP', 5),
    ('Nước hoa cao cấp', 'Chanel', 1), ('Nước hoa cao cấp', 'Dior', 2), ('Nước hoa cao cấp', 'Tom Ford', 3), ('Nước hoa cao cấp', 'Creed', 4), ('Nước hoa cao cấp', 'Jo Malone London', 5),
    ('Xe sưu tầm', 'Ferrari', 1), ('Xe sưu tầm', 'Porsche', 2), ('Xe sưu tầm', 'Lamborghini', 3), ('Xe sưu tầm', 'Mercedes-Benz', 4), ('Xe sưu tầm', 'Rolls-Royce', 5)
) AS v (category_name, brand_name, display_order)
JOIN catalog.category c ON c.category_name = v.category_name;
