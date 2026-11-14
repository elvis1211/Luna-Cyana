# Sprint 4: Cảnh báo chung cho cả sprint

## Mã ticket

| Ticket | Jira |
| --- | --- |
| S-01 | SCRUM-513 |
| S-02 | SCRUM-514 |
| S-03 | SCRUM-515 |
| S-04a | SCRUM-516 |
| S-04b | SCRUM-517 |
| S-05 | SCRUM-518 |
| S-14 | SCRUM-519 |
| S-16 | SCRUM-520 |

## Quyền sửa file

- **Mỗi người chỉ sửa file của ticket mình.** Không sửa file thuộc ticket của người khác, kể cả khi thấy lỗi nhỏ hay muốn dọn code. Cần đổi thì ghi comment vào ticket của người đó và chờ họ sửa hoặc đồng ý.
- **File dùng chung có chủ cố định.** Ai cần thì chỉ gọi hàm đã chốt chữ ký, không sửa bên trong.

  | File | Chủ sở hữu |
  | --- | --- |
  | `SecurityConfig` và các file phân quyền | S-01 |
  | `Product.java` và các chốt chặn công khai | S-04a |
  | `StaffTaskService` | S-03 |
  | `AuditService` | S-02 |

- **`application.yml`:** mỗi ticket chỉ thêm khoá cấu hình của mình, mỗi khoá một dòng riêng. Không sắp xếp lại hay đổi định dạng cả file, để tránh xung đột khi gộp.

## Migration

Mỗi số migration thuộc đúng một ticket. Không thêm hay sửa migration của ticket khác, không sửa V1 đến V22.

| Migration | Ticket |
| --- | --- |
| V23, V23_1 | S-01 |
| V24 | S-02 |
| V25 | S-03 |
| V26 | S-04a |
| V27, V28 | S-04b |
| V29 | S-14 |

## Nghiệp vụ và phân quyền

- **Một tài khoản một vai trò** (BUYER, SELLER, STAFF hoặc ADMIN) là quy tắc nghiệp vụ; sprint này **chưa ép bằng code**.
- **Phân quyền ba lớp:** Vai trò → Nhóm → Quyền kèm phạm vi. Không kiểm tra theo tên nhóm trong code; kiểm tra theo **quyền**.
- **Mọi API thay đổi dữ liệu của Staff phải ghi nhật ký (audit) trong cùng transaction.**
- **Không xóa hay gỡ code Auto-bid hiện có.** Bảng chốt BR-AUC-01 ghi giữ Auto-bid và làm ở các sprint sau.

## Thứ tự làm

- Đường găng: **S-01 → S-03 → S-05 → S-16**.
- Người cần hàm của ticket chưa xong thì gọi theo chữ ký đã chốt (dùng bản tạm nếu cần), rồi nối lại khi ticket kia merge.

## Phạm vi

Sprint này **chỉ làm backend**. Không đụng giao diện; mọi việc kiểm tra bằng API.

## Quy ước API

**Mã lỗi thống nhất:**

| Mã | Ý nghĩa |
| --- | --- |
| 400 | Dữ liệu sai |
| 403 | Không đủ quyền |
| 404 | Không tìm thấy |
| 409 | Xung đột trạng thái |
| 422 | Thiếu điều kiện nghiệp vụ |

**Phân trang và thời gian:**
- Phân trang bắt đầu từ `page=1` (theo quy ước toàn dự án), `size` mặc định 20, tối đa 100.
- Thời gian lưu dạng UTC.

## Kiểm thử

- Test song song (2 thread) là integration test `@SpringBootTest` chạy trên PostgreSQL local. **Không thêm Testcontainers.**
- Postman/Newman là công cụ ngoài, **không thêm vào `pom.xml`**.
