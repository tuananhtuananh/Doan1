let editingProductId = null;
let currentModalOrderId = null;
let cachedProducts = [];     // Cache danh sách sản phẩm phục vụ thống kê & tìm kiếm
let cachedOrders = [];       // Cache danh sách đơn hàng phục vụ thống kê & tìm kiếm
let currentSizeQuantities = {}; // Lưu trữ số lượng theo từng size dạng: {39: 10, 40: 10, ...}

const ORDER_STATUS_LABELS = {
    1: 'Chờ xác nhận',
    2: 'Đang giao hàng',
    3: 'Đã nhận hàng',
    4: 'Đã hủy'
};

function getOrderStatusBadge(status, statusDisplay) {
    const label = escapeHTML(statusDisplay || ORDER_STATUS_LABELS[status] || 'Không rõ');
    if (Number(status) === 3) return `<span class="badge in-stock">${label}</span>`;
    if (Number(status) === 4) return `<span class="badge out-stock">${label}</span>`;
    return `<span class="badge" style="background: rgba(245, 158, 11, 0.12); color: #d97706;">${label}</span>`;
}

function renderSizeStocksContainer() {
    const sizesInput = document.getElementById('productSizes');
    if (!sizesInput) return;

    const sizesStr = sizesInput.value;
    const sizes = [...new Set(
        sizesStr.split(',')
            .map(s => s.trim())
            .filter(s => s !== '' && !isNaN(s))
            .map(Number)
    )];

    const container = document.getElementById('sizeStocksContainer');
    if (!container) return;

    container.innerHTML = '';
    const newSizeQuantities = {};

    sizes.forEach(size => {
        const qty = currentSizeQuantities[size] !== undefined ? currentSizeQuantities[size] : 10;
        newSizeQuantities[size] = qty;

        const itemDiv = document.createElement('div');
        itemDiv.className = 'size-stock-item';
        itemDiv.innerHTML = `
            <label>Size ${size}</label>
            <input type="number" class="size-qty-input" data-size="${size}" value="${qty}" min="0" required oninput="handleSizeQtyChange(this)">
        `;
        container.appendChild(itemDiv);
    });

    currentSizeQuantities = newSizeQuantities;
    updateTotalQuantity();
}

function handleSizeQtyChange(input) {
    const size = Number(input.dataset.size);
    const val = Math.max(0, parseInt(input.value) || 0);
    currentSizeQuantities[size] = val;
    updateTotalQuantity();
}

function updateTotalQuantity() {
    const total = Object.values(currentSizeQuantities).reduce((sum, qty) => sum + qty, 0);
    const qtyInput = document.getElementById('productQuantity');
    if (qtyInput) {
        qtyInput.value = total;
    }
}

async function loadProducts() {
    try {
        const response = await fetch(`${API_BASE_URL}/products/`);
        if (response.ok) {
            const products = await response.json();
            cachedProducts = products;
            renderProductsList(products);
        }
    } catch (err) {
        console.error("Lỗi khi tải danh sách sản phẩm", err);
    }
}

function renderProductsList(products) {
    const tbody = document.getElementById('inventory-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">Không tìm thấy sản phẩm nào</td></tr>';
        return;
    }

    products.forEach(p => {
        const imageUrl = p.image ? p.image : '../../images/giay-da-bong.jpg';
        const statusHtml = p.quantity > 0
            ? `<span class="badge in-stock">Còn hàng (${p.quantity})</span>`
            : `<span class="badge out-stock">Hết hàng</span>`;

        tbody.innerHTML += `
            <tr>
                <td>
                    <div class="product-cell">
                        <img src="${escapeHTML(imageUrl)}" alt="Shoe" onerror="this.onerror=null; this.src='../../images/giay-da-bong.jpg';">
                        <span>${escapeHTML(p.name)}</span>
                    </div>
                </td>
                <td>${escapeHTML(p.brand || 'Khác')}</td>
                <td>${formatCurrencyVND(p.price)}</td>
                <td>${statusHtml}</td>
                <td>
                    <div class="action-btns">
                        <button type="button" class="btn-icon edit" onclick="editProduct(${p.id})"><i class='bx bx-edit-alt'></i></button>
                        <button type="button" class="btn-icon delete" onclick="deleteProduct(${p.id})"><i class='bx bx-trash'></i></button>
                    </div>
                </td>
            </tr>
        `;
    });
}

/**
 * Hàm thêm hoặc cập nhật một đôi giày (Chỉ dành cho chủ cửa hàng)
 */
async function addOrUpdateProduct(event) {
    event.preventDefault();

    const name = document.getElementById('productName').value;
    const price = document.getElementById('productPrice').value;
    const brand = document.getElementById('shoe-brand').value;
    const quantity = document.getElementById('productQuantity').value;
    const sizes = document.getElementById('productSizes').value;
    const desc = document.getElementById('shoe-desc').value;
    const imageFile = document.getElementById('productImageFile').files[0];

    const token = localStorage.getItem('token'); // Bắt buộc phải có token Admin
    if (!token) {
        alert("Bạn chưa đăng nhập hoặc không có quyền Admin!");
        return;
    }

    const formData = new FormData();
    formData.append('name', name);
    formData.append('brand', brand);
    formData.append('price', price);
    formData.append('quantity', quantity);
    formData.append('sizes', sizes);
    formData.append('size_stocks', JSON.stringify(currentSizeQuantities));
    formData.append('description', desc);

    // Chỉ đính kèm file nếu người dùng có chọn file mới
    if (imageFile) {
        formData.append('image', imageFile);
    }

    const url = editingProductId ? `${API_BASE_URL}/products/${editingProductId}/` : `${API_BASE_URL}/products/`;
    const method = editingProductId ? 'PATCH' : 'POST';

    try {
        const response = await fetch(url, {
            method: method,
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });

        if (response.ok) {
            alert(editingProductId ? "Đã cập nhật thành công!" : "Đã thêm giày mới thành công!");
            resetForm();
            loadProducts();
        } else {
            const errData = await response.json().catch(() => ({}));
            if (response.status === 401 || (errData && errData.code === 'token_not_valid')) {
                alert("Phiên làm việc của bạn đã hết hạn (Token hết hạn). Vui lòng đăng nhập lại!");
                logout();
                return;
            }
            const errMsg = errData.detail || errData.sizes || JSON.stringify(errData);
            alert("Đã xảy ra lỗi: " + errMsg);
        }
    } catch (error) {
        console.error("Lỗi khi lưu sản phẩm:", error);
    }
}

document.getElementById('addProductForm')?.addEventListener('submit', addOrUpdateProduct);

async function deleteProduct(productId) {
    if (!confirm("Bạn có chắc chắn muốn xóa sản phẩm này?")) return;
    const token = localStorage.getItem('token');
    try {
        const response = await fetch(`${API_BASE_URL}/products/${productId}/`, {
            method: 'DELETE',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        if (response.ok) {
            alert("Xóa thành công!");
            loadProducts();
        } else {
            const errData = await response.json().catch(() => ({}));
            if (response.status === 401 || (errData && errData.code === 'token_not_valid')) {
                alert("Phiên làm việc của bạn đã hết hạn (Token hết hạn). Vui lòng đăng nhập lại!");
                logout();
                return;
            }
            if (errData && errData.detail) {
                alert("Lỗi khi xóa: " + errData.detail);
            } else {
                alert("Lỗi khi xóa! Vui lòng kiểm tra lại quyền Admin của bạn.");
            }
        }
    } catch (error) {
        console.error("Lỗi khi xóa:", error);
    }
}

async function editProduct(productId) {
    try {
        const response = await fetch(`${API_BASE_URL}/products/${productId}/`);
        if (response.ok) {
            const p = await response.json();

            document.getElementById('productName').value = p.name;
            document.getElementById('productPrice').value = p.price;
            document.getElementById('shoe-brand').value = p.brand || 'Khác';
            document.getElementById('productSizes').value = p.sizes || '39,40,41,42,43,44,45';
            document.getElementById('shoe-desc').value = p.description || '';

            currentSizeQuantities = {};
            if (p.variants && p.variants.length > 0) {
                p.variants.forEach(v => {
                    currentSizeQuantities[v.size] = v.stock;
                });
            } else {
                const defaultSizes = (p.sizes || '39,40,41,42,43,44,45').split(',').map(s => Number(s.trim()));
                defaultSizes.forEach(sz => {
                    currentSizeQuantities[sz] = 0;
                });
            }
            renderSizeStocksContainer();

            // Bỏ require cho thẻ input file khi đang edit (nếu không chọn file mới thì giữ nguyên file cũ)
            document.getElementById('productImageFile').required = false;

            const formBtn = document.querySelector('#addProductForm button[type="submit"]');
            if (formBtn) formBtn.innerText = 'Cập nhật Sản Phẩm';

            const formHeader = document.querySelector('.add-product-card h2');
            if (formHeader) formHeader.innerHTML = `<i class='bx bx-edit-alt'></i> Đang Sửa: ${escapeHTML(p.name)}`;

            editingProductId = productId;

            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    } catch (error) {
        console.error("Lỗi tải thông tin sản phẩm", error);
    }
}

function resetForm() {
    document.getElementById('addProductForm').reset();
    document.getElementById('productImageFile').required = true;
    editingProductId = null;

    const formBtn = document.querySelector('#addProductForm button[type="submit"]');
    if (formBtn) formBtn.innerText = 'Lưu Sản Phẩm';

    const formHeader = document.querySelector('.add-product-card h2');
    if (formHeader) formHeader.innerHTML = `<i class='bx bx-plus-circle'></i> Thêm Sản Phẩm Mới`;

    currentSizeQuantities = {};
    renderSizeStocksContainer();
}

document.addEventListener("DOMContentLoaded", () => {
    // Kiểm tra quyền đăng nhập & quyền Admin trước khi hiển thị trang quản trị
    if (!isLoggedIn() || !isAdminUser()) {
        alert("Bạn cần đăng nhập bằng tài khoản Quản trị viên (Admin) để truy cập trang này!");
        window.location.href = '../login.html';
        return;
    }

    loadOverviewStats();

    const sizesInput = document.getElementById('productSizes');
    if (sizesInput) {
        sizesInput.addEventListener('input', renderSizeStocksContainer);
        renderSizeStocksContainer();
    }
});

// Chuyển đổi qua lại giữa các section trong dashboard
function switchSection(sectionId) {
    const searchInput = document.getElementById('dashboard-search');
    if (searchInput) searchInput.value = '';

    document.querySelectorAll('.dashboard-section').forEach(sec => {
        sec.style.display = 'none';
    });

    const activeSection = document.getElementById(`${sectionId}-section`);
    if (activeSection) {
        activeSection.style.display = 'block';
    }

    document.querySelectorAll('#sidebar-menu li').forEach(li => {
        li.classList.remove('active');
        if (li.getAttribute('data-section') === sectionId) {
            li.classList.add('active');
        }
    });

    if (sectionId === 'overview') {
        loadOverviewStats();
    } else if (sectionId === 'products') {
        loadProducts();
    } else if (sectionId === 'orders') {
        loadOrders();
    }
}

function renderOverviewTables(orders, products) {
    // Hiển thị 5 đơn hàng mới nhất
    const recentOrdersBody = document.getElementById('recent-orders-body');
    if (recentOrdersBody) {
        recentOrdersBody.innerHTML = '';
        const recentOrders = orders.slice(0, 5);
        if (recentOrders.length === 0) {
            recentOrdersBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">Chưa có đơn hàng nào</td></tr>';
        } else {
            recentOrders.forEach(o => {
                recentOrdersBody.innerHTML += `
                    <tr>
                        <td><strong>#${o.id}</strong></td>
                        <td>${new Date(o.created_at).toLocaleString('vi-VN')}</td>
                        <td>${getOrderStatusBadge(o.status, o.status_display)}</td>
                        <td style="color: var(--danger); font-weight: 600;">${formatCurrencyVND(o.total_price)}</td>
                        <td>
                            <button class="btn-icon edit" onclick="viewOrderDetails(${o.id})"><i class='bx bx-show'></i></button>
                        </td>
                    </tr>
                `;
            });
        }
    }

    // Cảnh báo hết hàng/sắp hết hàng (tồn kho < 5)
    const lowStockBody = document.getElementById('low-stock-body');
    if (lowStockBody) {
        lowStockBody.innerHTML = '';
        const lowStockProducts = products.filter(p => p.quantity < 5);
        if (lowStockProducts.length === 0) {
            lowStockBody.innerHTML = '<tr><td colspan="2" style="text-align: center; color: var(--success); padding: 20px 0;">Không có sản phẩm nào sắp hết hàng</td></tr>';
        } else {
            lowStockProducts.forEach(p => {
                const isOut = p.quantity === 0;
                const badgeStyle = isOut
                    ? ''
                    : ' style="background: rgba(245, 158, 11, 0.15); color: #d97706;"';
                const statusClass = isOut ? 'badge out-stock' : 'badge';
                const statusText = isOut ? 'Hết hàng' : `Chỉ còn ${p.quantity}`;
                const imgSrc = escapeHTML(p.image || '../../images/giay-da-bong.jpg');
                lowStockBody.innerHTML += `
                    <tr>
                        <td>
                            <div class="product-cell">
                                <img src="${imgSrc}" alt="Shoe" style="width: 32px; height: 32px;" onerror="this.onerror=null; this.src='../../images/giay-da-bong.jpg';">
                                <span style="font-size: 13px;">${escapeHTML(p.name)}</span>
                            </div>
                        </td>
                        <td><span class="${statusClass}"${badgeStyle}>${statusText}</span></td>
                    </tr>
                `;
            });
        }
    }
}

// Tải thông tin thống kê chung & cập nhật Widgets
async function loadOverviewStats() {
    try {
        const prodRes = await fetch(`${API_BASE_URL}/products/`);
        if (prodRes.ok) {
            cachedProducts = await prodRes.json();
        }

        const token = localStorage.getItem('token');
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
        const orderRes = await fetch(`${API_BASE_URL}/orders/`, { headers });
        if (orderRes.status === 401) {
            alert("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!");
            logout();
            return;
        }
        if (orderRes.ok) {
            cachedOrders = await orderRes.json();
        }

        const totalProducts = cachedProducts.length;
        const totalOrders = cachedOrders.length;
        const totalRevenue = cachedOrders
            .filter(o => Number(o.status) !== 4)
            .reduce((sum, o) => sum + parseFloat(o.total_price), 0);

        document.getElementById('stat-products').innerText = totalProducts;
        document.getElementById('stat-orders').innerText = totalOrders;
        document.getElementById('stat-revenue').innerText = formatCurrencyVND(totalRevenue);

        renderOverviewTables(cachedOrders, cachedProducts);
    } catch (err) {
        console.error("Lỗi khi tải dữ liệu tổng quan:", err);
    }
}

// Tải toàn bộ đơn hàng
async function loadOrders() {
    const token = localStorage.getItem('token');
    const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
    try {
        // Fetch products first if not cached
        if (cachedProducts.length === 0) {
            const prodRes = await fetch(`${API_BASE_URL}/products/`);
            if (prodRes.ok) cachedProducts = await prodRes.json();
        }

        const response = await fetch(`${API_BASE_URL}/orders/`, { headers });
        if (response.status === 401) {
            alert("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại!");
            logout();
            return;
        }
        if (response.ok) {
            const orders = await response.json();
            cachedOrders = orders;
            renderOrders(orders);
        }
    } catch (err) {
        console.error("Lỗi khi tải danh sách đơn hàng:", err);
    }
}

// Render danh sách đơn hàng ra bảng
function renderOrders(orders) {
    const tbody = document.getElementById('orders-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (orders.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-muted); padding: 20px 0;">Không tìm thấy đơn hàng nào</td></tr>';
        return;
    }

    orders.forEach(o => {
        const itemsHtml = o.items.map(item => {
            const prod = cachedProducts.find(p => p.id === item.product);
            const name = escapeHTML(item.product_name || (prod ? prod.name : `Sản phẩm #${item.product}`));
            return `<div style="margin-bottom: 4px;"><strong>${name}</strong> (Size ${item.size}) x${item.quantity}</div>`;
        }).join('');

        tbody.innerHTML += `
            <tr>
                <td><strong>#${o.id}</strong></td>
                <td>${new Date(o.created_at).toLocaleString('vi-VN')}</td>
                <td>${itemsHtml}</td>
                <td>
                    <select onchange="updateOrderStatus(${o.id}, this.value)" style="padding: 6px 10px; border-radius: 6px; border: 1px solid var(--border-color); font-size: 13px;">
                        <option value="1" ${Number(o.status) === 1 ? 'selected' : ''}>Chờ xác nhận</option>
                        <option value="2" ${Number(o.status) === 2 ? 'selected' : ''}>Đang giao hàng</option>
                        <option value="3" ${Number(o.status) === 3 ? 'selected' : ''}>Đã nhận hàng</option>
                        <option value="4" ${Number(o.status) === 4 ? 'selected' : ''}>Đã hủy</option>
                    </select>
                </td>
                <td style="color: var(--danger); font-weight: 600;">${formatCurrencyVND(o.total_price)}</td>
                <td>
                    <button class="btn-outline" style="display: flex; align-items: center; gap: 6px;" onclick="viewOrderDetails(${o.id})">
                        <i class='bx bx-show' style="font-size: 16px;"></i> Chi tiết
                    </button>
                </td>
            </tr>
        `;
    });
}

// Cập nhật trạng thái đơn hàng lên Backend
async function updateOrderStatus(orderId, newStatus) {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
        const response = await fetch(`${API_BASE_URL}/orders/${orderId}/`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ status: Number(newStatus) })
        });
        if (response.ok) {
            const updatedOrder = await response.json();
            const idx = cachedOrders.findIndex(o => o.id === orderId);
            if (idx !== -1) cachedOrders[idx] = updatedOrder;
            loadOverviewStats();
            if (document.getElementById('orders-section')?.style.display === 'block') {
                renderOrders(cachedOrders);
            }
        } else {
            const errData = await response.json().catch(() => ({}));
            alert("Không thể cập nhật trạng thái đơn hàng: " + (errData.detail || JSON.stringify(errData)));
        }
    } catch (err) {
        console.error("Lỗi khi cập nhật trạng thái đơn hàng:", err);
        alert("Lỗi kết nối máy chủ khi cập nhật đơn hàng.");
    }
}

function updateOrderStatusFromModal(newStatus) {
    if (currentModalOrderId) {
        updateOrderStatus(currentModalOrderId, newStatus);
    }
}

// Xem chi tiết một đơn hàng trên Modal
function viewOrderDetails(orderId) {
    const order = cachedOrders.find(o => o.id === orderId);
    if (!order) return;

    currentModalOrderId = order.id;
    document.getElementById('modal-order-id').innerText = `#${order.id}`;
    document.getElementById('modal-order-date').innerText = new Date(order.created_at).toLocaleString('vi-VN');
    document.getElementById('modal-order-total').innerText = formatCurrencyVND(order.total_price);

    const statusSelect = document.getElementById('modal-order-status');
    if (statusSelect) {
        statusSelect.value = String(order.status || 1);
    }

    const itemsTbody = document.getElementById('modal-order-items');
    if (itemsTbody) {
        itemsTbody.innerHTML = '';
        order.items.forEach(item => {
            const prod = cachedProducts.find(p => p.id === item.product);
            const name = escapeHTML(item.product_name || (prod ? prod.name : `Sản phẩm #${item.product}`));
            const img = escapeHTML((prod && prod.image) ? prod.image : '../../images/giay-da-bong.jpg');
            const unitPrice = parseFloat(item.price);
            const qty = item.quantity;
            const subtotal = unitPrice * qty;

            itemsTbody.innerHTML += `
                <tr>
                    <td>
                        <div class="product-cell">
                            <img src="${img}" alt="Shoe" style="width: 40px; height: 40px; border-radius: 6px;" onerror="this.onerror=null; this.src='../../images/giay-da-bong.jpg';">
                            <span>${name}</span>
                        </div>
                    </td>
                    <td>${item.size}</td>
                    <td>${formatCurrencyVND(unitPrice)}</td>
                    <td>${qty}</td>
                    <td style="font-weight: 600;">${formatCurrencyVND(subtotal)}</td>
                </tr>
            `;
        });
    }

    document.getElementById('order-detail-modal').classList.add('active');
}

function closeOrderModal() {
    currentModalOrderId = null;
    document.getElementById('order-detail-modal').classList.remove('active');
}

// Xử lý tìm kiếm động trên cả 3 tab: Tổng quan, Sản phẩm, Đơn hàng
function handleSearch(query) {
    const q = query.toLowerCase().trim();

    const activeSection = document.querySelector('.dashboard-section[style*="display: block"]') ||
        document.querySelector('.dashboard-section:not([style*="display: none"])');
    if (!activeSection) return;

    const sectionId = activeSection.id;
    if (sectionId === 'overview-section') {
        const filteredProducts = cachedProducts.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.brand && p.brand.toLowerCase().includes(q))
        );
        const filteredOrders = cachedOrders.filter(o => {
            if (o.id.toString().includes(q)) return true;
            return o.items.some(item => {
                const prod = cachedProducts.find(p => p.id === item.product);
                const prodName = item.product_name || (prod ? prod.name : '');
                return prodName.toLowerCase().includes(q);
            });
        });
        renderOverviewTables(filteredOrders, filteredProducts);
    } else if (sectionId === 'products-section') {
        const filtered = cachedProducts.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.brand && p.brand.toLowerCase().includes(q))
        );
        renderProductsList(filtered);
    } else if (sectionId === 'orders-section') {
        const filtered = cachedOrders.filter(o => {
            if (o.id.toString().includes(q)) return true;
            return o.items.some(item => {
                const prod = cachedProducts.find(p => p.id === item.product);
                const prodName = item.product_name || (prod ? prod.name : '');
                return prodName.toLowerCase().includes(q);
            });
        });
        renderOrders(filtered);
    }
}
