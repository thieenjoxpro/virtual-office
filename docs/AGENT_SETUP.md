# Cài Virtual Office hook trên một máy — hướng dẫn cho agent

Tài liệu này viết để **một agent (Claude Code) trên máy người dùng tự làm từ đầu đến cuối**. Người dùng chỉ cần dán prompt ở mục 0.

Kết quả: mọi session Claude Code trên máy hiện realtime trong văn phòng ảo. **Mỗi git worktree (vd mỗi worktree Orca) tự nhận một bàn ở khu DEV**: lần lượt các dev có tên (Văn Thiện, Sang Phạm, …), hết thì tự tạo bàn mới với tên ngẫu nhiên.

---

## 0. Prompt để người dùng dán vào Claude Code

```text
Đọc file docs/AGENT_SETUP.md trong repo virtual-office (https://github.com/thieenjoxpro/virtual-office)
và làm theo để cài Virtual Office hook cho máy này.
- Thư mục repo: D:\Dev_Workspace\virtual-office\virtual-office (clone nếu chưa có, git pull nếu có rồi)
- API URL: https://virtual-office-kf6f.onrender.com
- memberKey: an-laptop
- Token: lấy từ biến môi trường OFFICE_TOKEN (nếu không có thì hỏi tôi)
Làm xong thì báo kết quả `--check` và những gì tôi cần tự làm.
```

> Để token không nằm trong lịch sử chat, người dùng có thể đặt trước khi mở Claude Code:
> PowerShell `$env:OFFICE_TOKEN="<INGEST_TOKEN>"` · macOS/Linux `export OFFICE_TOKEN='<INGEST_TOKEN>'`.

---

## 1. Thông tin agent cần có

| Tên          | Ví dụ                                            | Nguồn                                                                                                                               |
| ------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| API URL      | `https://virtual-office-kf6f.onrender.com`       | Người dùng / trang service trên Render (không có `/` cuối)                                                                          |
| Token        | (chuỗi bí mật)                                   | Env `OFFICE_TOKEN`, hoặc hỏi người dùng. Render → service → **Environment** → `INGEST_TOKEN`                                        |
| memberKey    | `an-laptop`                                      | Người dùng. Tên **máy** (tuỳ ý). Đặt bằng `hookKey` của một nhân viên (vd `linh-pham`) để mọi session của máy luôn vào bàn người đó |
| Thư mục repo | `D:\Dev_Workspace\virtual-office\virtual-office` | Người dùng                                                                                                                          |

**Quy tắc cho agent**

- Không ghi token vào file nào trong repo, không commit, không in token ra màn hình khi không cần.
- Không sửa tay `~/.claude/settings.json`: dùng script `install.mjs` (giữ nguyên hook của Orca và công cụ khác, tự backup, không tạo trùng).
- Mỗi máy dùng **một** `memberKey`. Không đăng ký hook vừa ở file của máy vừa ở `.claude/settings*.json` của dự án (sẽ gửi event 2 lần).

## 2. Kiểm tra điều kiện

```powershell
node -v      # phải >= v20
git --version
```

Thiếu Node 20+ → dừng và báo người dùng cài Node LTS (https://nodejs.org). Không cần `pnpm` để cài hook.

## 3. Lấy / cập nhật repo

Nếu thư mục repo **chưa có**:

```powershell
git clone https://github.com/thieenjoxpro/virtual-office.git D:\Dev_Workspace\virtual-office\virtual-office
```

Nếu **đã có**:

```powershell
git -C D:\Dev_Workspace\virtual-office\virtual-office pull
```

(Repo private: nếu `git clone` đòi đăng nhập, để người dùng đăng nhập GitHub — agent không tự nhập mật khẩu.)

## 4. Cài hook (một lệnh)

Windows PowerShell (token lấy từ env `OFFICE_TOKEN`):

```powershell
node D:\Dev_Workspace\virtual-office\virtual-office\packages\hook\scripts\install.mjs --api-url https://virtual-office-kf6f.onrender.com --member an-laptop
```

macOS / Linux:

```bash
node ~/code/virtual-office/packages/hook/scripts/install.mjs --api-url https://virtual-office-kf6f.onrender.com --member an-laptop
```

Nếu không có env `OFFICE_TOKEN`, thêm `--token <INGEST_TOKEN>`.

Script sẽ:

1. Thêm hook `office-hook.mjs` cho `SessionStart`, `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SessionEnd` vào `~/.claude/settings.json` — **bên cạnh** hook có sẵn (Orca…), không đụng các cài đặt khác. Chạy lại bao nhiêu lần cũng không bị trùng; đường dẫn cũ được thay bằng đường dẫn mới.
2. Lần đầu sửa file: lưu bản gốc ở `~/.claude/settings.json.before-virtual-office`.
3. Ghi `~/.virtual-office.json` (`apiUrl`, `token`, `memberKey`; UTF-8 không BOM).
4. Đánh thức server (chờ tối đa ~90s với gói Free của Render) và gửi thử 1 session `install-check` (server không lưu) → báo **Kết nối OK**, hoặc lỗi rõ ràng: token sai (401), không gọi được API.

Mã thoát: `0` OK · `1` lỗi cấu hình (không ghi gì) · `2` đã cài nhưng kiểm tra kết nối thất bại.

Tuỳ chọn: `--dry-run` (chỉ in ra settings sẽ ghi), `--skip-test`, `--settings <file>`, `--config <file>`, `--node <đường dẫn node>` (khi Claude Code không thấy `node` trong PATH).

## 5. Xác minh

```powershell
node D:\Dev_Workspace\virtual-office\virtual-office\packages\hook\scripts\install.mjs --check
```

Phải thấy `đủ 6 hook ✓` và `config ✓`.

Sau đó **người dùng tự làm** (agent nhắc lại trong báo cáo):

1. Khởi động lại Claude Code — **và đóng/mở lại các session trong Orca** — để nạp hook mới. Hook chỉ được nạp khi session khởi động.
2. Gõ `/hooks` → `PreToolUse` → `*` → thấy dòng `node …/office-hook.mjs PreToolUse` cạnh hook Orca.
3. Mở web (URL ở trên) → khu DEV → bàn được gán cho worktree đổi trạng thái khi Claude làm việc (bấm `E` vào nhân vật để xem worktree / branch).

## 6. Orca IDE / nhiều worktree song song

- Hook gửi kèm **tên repo, thư mục worktree và branch** (đọc bằng `git` một lần mỗi session; không bao giờ gửi URL remote). Server gán **mỗi worktree một bàn DEV**: bàn đầu tiên không có hoạt động trong 3 ngày (ưu tiên nhân viên có tên), hết bàn thì tạo bàn mới (tên ngẫu nhiên, ẩn sau 7 ngày không dùng).
- Nhiều tab Orca trong **cùng** worktree → cùng một bàn, tên có `×N`; NPC hiện session cần chú ý nhất: WAITING_INPUT (`!`) > BLOCKED > TESTING > CODING > THINKING > IDLE.
- Muốn đổi bàn: bấm `E` vào nhân vật → **Worktree của bàn này** → **Chuyển sang…** (session đang mở chuyển theo).
- Một session không đổi bàn giữa chừng. Session `WAITING_INPUT` không bị chuyển sang IDLE; chỉ bị coi là bỏ dở sau 12 giờ.
- Không cần `OFFICE_CONFIG` riêng cho từng worktree nữa (cách cũ vẫn chạy: memberKey trùng `hookKey` nhân viên → luôn vào bàn đó).
- Nếu Orca **ghi lại** `settings.json` (mất hook): chạy `install.mjs --check`; báo thiếu thì chạy lại lệnh cài ở mục 4.

## 7. Lỗi thường gặp

| Hiện tượng                             | Xử lý                                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `--check` báo thiếu hook               | Chạy lại lệnh cài ở mục 4                                                                                |
| `settings.json không phải JSON hợp lệ` | Script không ghi đè. Sửa lỗi cú pháp (hoặc khôi phục `settings.json.before-virtual-office`) rồi chạy lại |
| `Token sai (401)`                      | Lấy lại `INGEST_TOKEN` trên Render, chạy lại với `--token`                                               |
| `Không gọi được /api/health`           | Sai URL, mạng chặn, hoặc server đang deploy. Mở URL trên trình duyệt, thử lại                            |
| `/hooks` không thấy office-hook        | Chưa khởi động lại Claude Code / session Orca                                                            |
| Mất vài event đầu ngày                 | Gói Free ngủ; hook chỉ chờ 1.5s để không làm chậm Claude. Mở web trước khi làm việc                      |
| Hook báo `node` không tìm thấy         | Chạy lại cài đặt với `--node "C:/Program Files/nodejs/node.exe"`                                         |

## 8. Gỡ cài đặt

```powershell
node D:\Dev_Workspace\virtual-office\virtual-office\packages\hook\scripts\install.mjs --uninstall
```

Chỉ gỡ hook Virtual Office, giữ nguyên hook Orca. Thêm `--purge` để xoá luôn `~/.virtual-office.json`. Khởi động lại Claude Code.
