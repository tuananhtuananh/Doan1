// URL của Backend (Tự động khớp khi chạy trực tiếp trên Django port 8000, fallback localhost:8000 khi dùng Live Server)
const BACKEND_BASE_URL = (window.location.port === '8000' && window.location.protocol.startsWith('http'))
    ? window.location.origin
    : 'http://localhost:8000';
const API_BASE_URL = `${BACKEND_BASE_URL}/api`;

/**
 * Hàm thoát ký tự HTML đặc biệt để phòng chống XSS khi chèn vào innerHTML
 */
function escapeHTML(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/**
 * Kiểm tra trang hiện tại có nằm trong thư mục HTML/Owner/ không
 */
function isOwnerPage() {
    return /\/Owner\//i.test(window.location.pathname);
}

/**
 * Hàm định dạng số tiền sang chuẩn VNĐ (Ví dụ: 100000 -> 100.000 ₫)
 */
function formatCurrencyVND(amount) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
}

/**
 * Hàm tải Header chung cho các trang
 */
function loadComponents() {
    const headerElement = document.getElementById("header");

    // Nếu header đã có nội dung inline (ví dụ dashboard.html), không cần fetch
    if (headerElement && headerElement.innerHTML.trim() !== '') {
        updateHeaderAuth();
        return;
    }

    const prefix = isOwnerPage() ? '../' : '';

    fetch(`${prefix}component/header.html`)
        .then(response => {
            if (!response.ok) throw new Error('Header not found');
            return response.text();
        })
        .then(data => {
            if (headerElement) {
                headerElement.innerHTML = data;
                updateHeaderAuth();
            }
        })
        .catch(error => console.warn("Lỗi tải header (bỏ qua nếu dùng header tĩnh):", error));
}

/**
 * Kiểm tra người dùng đã đăng nhập chưa thông qua localStorage
 */
function isLoggedIn() {
    return localStorage.getItem('token') !== null;
}

/**
 * Lấy thông tin user hiện tại từ localStorage
 */
function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem('user'));
    } catch (e) {
        return null;
    }
}

/**
 * Kiểm tra tài khoản hiện tại có quyền quản trị (staff/superuser) hay không
 */
function isAdminUser() {
    const user = getCurrentUser();
    return Boolean(isLoggedIn() && user && (user.is_staff || user.is_superuser));
}

/**
 * Hàm Đăng xuất
 */
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('cart'); // Xóa giỏ hàng cục bộ khi đăng xuất để tránh lộ dữ liệu
    window.location.href = isOwnerPage() ? '../login.html' : 'login.html';
}

/**
 * Cập nhật hiển thị các nút trên header dựa theo trạng thái đăng nhập
 */
function updateHeaderAuth() {
    const navRegister = document.getElementById('nav-register');
    const navLogin = document.getElementById('nav-login');
    const navLogout = document.getElementById('nav-logout');

    if (isLoggedIn()) {
        if (navRegister) navRegister.style.display = 'none';
        if (navLogin) navLogin.style.display = 'none';
        if (navLogout) navLogout.style.display = 'block';
    } else {
        if (navRegister) navRegister.style.display = 'block';
        if (navLogin) navLogin.style.display = 'block';
        if (navLogout) navLogout.style.display = 'none';
    }
}

document.addEventListener("DOMContentLoaded", () => {
    loadComponents();
});
