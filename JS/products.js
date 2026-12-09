// Danh sách sản phẩm mock dùng làm fallback khi backend không hoạt động hoặc không có sản phẩm
const MOCK_PRODUCTS = [
    {
        id: 101,
        name: "Nike Air Max 90 Ultimate",
        brand: "Nike",
        price: 3450000,
        sizes: "39,40,41,42,43,44,45",
        quantity: 20,
        image: "../images/nike.jpg"
    },
    {
        id: 102,
        name: "Adidas Ultraboost Light",
        brand: "Adidas",
        price: 4500000,
        sizes: "39,40,41,42,43,44,45",
        quantity: 15,
        image: "../images/adidas.jpg"
    },
    {
        id: 103,
        name: "Puma Suede Classic Plus",
        brand: "Puma",
        price: 2200000,
        sizes: "39,40,41,42,43,44,45",
        quantity: 18,
        image: "../images/Puma.avif"
    },
    {
        id: 104,
        name: "Nike ACG Trail Fly",
        brand: "Nike",
        price: 3800000,
        sizes: "39,40,41,42,43,44,45",
        quantity: 12,
        image: "../images/NIKE+ACG+ULTRAFLY+TRAIL.avif"
    },
    {
        id: 105,
        name: "Giày Thể Thao Đa Năng",
        brand: "Khác",
        price: 950000,
        sizes: "39,40,41,42,43,44,45",
        quantity: 25,
        image: "../images/giay-da-bong.jpg"
    }
];

let allProducts = [];

/**
 * Hàm lấy danh sách sản phẩm từ API và hiển thị
 */
async function fetchProducts() {
    try {
        const response = await fetch(`${API_BASE_URL}/products/`);
        if (!response.ok) throw new Error("Network response was not ok");

        const products = await response.json();
        allProducts = products.length === 0 ? MOCK_PRODUCTS : products;
    } catch (error) {
        console.error("Lỗi khi lấy danh sách sản phẩm từ API, sử dụng mock data:", error);
        allProducts = MOCK_PRODUCTS;
    }
    applyFilters();
}

/**
 * Hàm áp dụng bộ lọc: Hãng, Giá, Size
 */
function applyFilters() {
    const brandFilter = document.querySelector('#filter-brand .custom-option.selected')?.getAttribute('data-value') || "";
    const priceFilter = document.querySelector('#filter-price .custom-option.selected')?.getAttribute('data-value') || "";
    const sizeFilter = document.querySelector('#filter-size .custom-option.selected')?.getAttribute('data-value') || "";

    let filtered = allProducts;

    if (brandFilter) {
        filtered = filtered.filter(p => p.brand === brandFilter);
    }

    if (priceFilter) {
        if (priceFilter === 'under1') {
            filtered = filtered.filter(p => Number(p.price) < 1000000);
        } else if (priceFilter === '1to3') {
            filtered = filtered.filter(p => Number(p.price) >= 1000000 && Number(p.price) <= 3000000);
        } else if (priceFilter === 'over3') {
            filtered = filtered.filter(p => Number(p.price) > 3000000);
        }
    }

    // Lọc theo Kích cỡ còn hàng (ưu tiên kiểm tra stock > 0 từ variants)
    if (sizeFilter) {
        filtered = filtered.filter(p => {
            if (p.variants && p.variants.length > 0) {
                return p.variants.some(v => String(v.size) === sizeFilter && Number(v.stock) > 0);
            }
            if (!p.sizes) return false;
            const sizesList = p.sizes.split(',').map(s => s.trim());
            return sizesList.includes(sizeFilter);
        });
    }

    renderProducts(filtered);
}

/**
 * Hàm vẽ HTML danh sách sản phẩm
 */
function renderProducts(products) {
    const productContainer = document.getElementById('product-list');
    if (!productContainer) return;

    productContainer.innerHTML = '';

    if (products.length === 0) {
        productContainer.innerHTML = '<p style="grid-column: 1 / -1; text-align: center; color: #888; padding: 40px 0; font-size: 1.1rem;">Không tìm thấy sản phẩm nào khớp với bộ lọc!</p>';
        return;
    }

    products.forEach(product => {
        const imageUrl = product.image ? product.image : '../images/giay-da-bong.jpg';
        const safeName = escapeHTML(product.name);
        const productHTML = `
            <div class="product-card" onclick="location.href='product-detail.html?id=${product.id}'" style="cursor: pointer;">
                <img src="${escapeHTML(imageUrl)}" alt="${safeName}" onerror="this.onerror=null; this.src='../images/giay-da-bong.jpg';" />
                <h3>${safeName}</h3>
                <p class="price">${formatCurrencyVND(product.price)}</p>
                <button onclick="event.stopPropagation(); addToCart(${product.id})">Thêm vào giỏ</button>
            </div>
        `;
        productContainer.insertAdjacentHTML('beforeend', productHTML);
    });
}

/**
 * Hàm thêm một sản phẩm vào Giỏ Hàng (Ưu tiên size 40, nếu hết thì chọn size đầu tiên còn hàng)
 */
function addToCart(id) {
    const product = allProducts.find(p => p.id === id);
    if (!product) return;

    let cart = JSON.parse(localStorage.getItem('cart')) || [];
    let chosenSize = 40;
    let stock = 0;

    if (product.variants && product.variants.length > 0) {
        const size40 = product.variants.find(v => String(v.size) === "40" && Number(v.stock) > 0);
        const firstAvailable = size40 || product.variants.find(v => Number(v.stock) > 0);
        if (!firstAvailable) {
            alert(`Sản phẩm "${product.name}" hiện đã hết hàng!`);
            return;
        }
        chosenSize = firstAvailable.size;
        stock = Number(firstAvailable.stock) || 0;
    } else {
        stock = Number(product.quantity) || 0;
        if (stock <= 0) {
            alert(`Sản phẩm "${product.name}" hiện đã hết hàng!`);
            return;
        }
    }

    let existingItem = cart.find(item => item.id === id && String(item.size) === String(chosenSize));
    let currentInCart = existingItem ? (parseInt(existingItem.quantity) || 0) : 0;

    if (currentInCart + 1 > stock) {
        alert(`Không thể thêm. Số lượng trong giỏ hàng đã đạt giới hạn tồn kho cho Size ${chosenSize} (Còn lại: ${stock} sản phẩm).`);
        return;
    }

    const imageUrl = product.image ? product.image : '../images/giay-da-bong.jpg';

    if (existingItem) {
        existingItem.quantity = currentInCart + 1;
    } else {
        cart.push({
            id: product.id,
            name: product.name,
            price: Number(product.price),
            image: imageUrl,
            quantity: 1,
            size: chosenSize,
            selected: true
        });
    }

    localStorage.setItem('cart', JSON.stringify(cart));
    alert(`Đã thêm "${product.name}" (Size ${chosenSize}) vào giỏ hàng!`);

    // Đồng bộ ngay lập tức lên cơ sở dữ liệu nếu đã đăng nhập
    if (typeof isLoggedIn === 'function' && isLoggedIn()) {
        const token = localStorage.getItem('token');
        fetch(`${API_BASE_URL}/add-to-cart/`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                product_id: id,
                size: chosenSize,
                quantity: 1
            })
        }).catch(err => console.error("Lỗi đồng bộ giỏ hàng lên backend:", err));
    }
}

/**
 * Hàm khởi tạo và cấu hình các bộ lọc custom (custom dropdown)
 */
function setupCustomSelects() {
    const customSelects = document.querySelectorAll('.custom-select');

    customSelects.forEach(select => {
        const trigger = select.querySelector('.select-trigger');
        const options = select.querySelectorAll('.custom-option');

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();

            customSelects.forEach(otherSelect => {
                if (otherSelect !== select) {
                    otherSelect.classList.remove('active');
                }
            });

            select.classList.toggle('active');
        });

        options.forEach(option => {
            option.addEventListener('click', (e) => {
                e.stopPropagation();

                options.forEach(opt => opt.classList.remove('selected'));
                option.classList.add('selected');
                trigger.querySelector('span').textContent = option.textContent;
                select.classList.remove('active');

                applyFilters();
            });
        });
    });

    document.addEventListener('click', () => {
        customSelects.forEach(select => {
            select.classList.remove('active');
        });
    });
}

document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById('product-list')) {
        fetchProducts();
        setupCustomSelects();
    }
});
