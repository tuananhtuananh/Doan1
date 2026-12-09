from django.shortcuts import get_object_or_404
from django.db import transaction
from rest_framework import generics, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated, AllowAny, IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from django.contrib.auth.models import User
from .models import Product, ProductVariant, CartItem, Order, OrderItem, Review
from .serializers import (
    RegisterSerializer,
    ProductSerializer,
    CartItemSerializer,
    OrderSerializer,
    ReviewSerializer
)

# === API ĐĂNG KÝ ===
class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = (AllowAny,)
    serializer_class = RegisterSerializer

from rest_framework.permissions import BasePermission, SAFE_METHODS

class IsAdminOrReadOnly(BasePermission):
    """
    Chỉ cho phép tài khoản Admin (is_staff=True) thêm, sửa, xóa sản phẩm.
    Cho phép xem sản phẩm (GET) đối với mọi đối tượng.
    """
    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return bool(request.user and request.user.is_authenticated and request.user.is_staff)

# === API SẢN PHẨM ===
class ProductListAPIView(generics.ListCreateAPIView):
    queryset = Product.objects.all().order_by('id')
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]

class ProductDetailAPIView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    permission_classes = [IsAdminOrReadOnly]

    def destroy(self, request, *args, **kwargs):
        from django.db.models import ProtectedError
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "Không thể xóa sản phẩm này vì đã có đơn hàng liên kết với nó. Bạn chỉ có thể cập nhật số lượng tồn kho của sản phẩm về 0!"},
                status=status.HTTP_400_BAD_REQUEST
            )

# === API GIỎ HÀNG (THEO USER) ===
class CartItemListAPIView(generics.ListAPIView):
    serializer_class = CartItemSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return CartItem.objects.filter(user=self.request.user).order_by('-added_at')

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_to_cart_api(request):
    try:
        data = request.data
        product_id = data.get('product_id')
        size = int(data.get('size', 40))
        quantity = int(data.get('quantity', 1))
        color = data.get('color', None)

        if quantity <= 0:
            return Response({'error': 'Số lượng phải lớn hơn 0.'}, status=status.HTTP_400_BAD_REQUEST)
        
        product = get_object_or_404(Product, id=product_id)
        
        variant_qs = ProductVariant.objects.filter(product=product, size=size)
        if color:
            variant_qs = variant_qs.filter(color=color)
            
        variant = variant_qs.first()
        if not variant:
            return Response({
                'error': f'Kích cỡ {size} của sản phẩm "{product.name}" hiện không tồn tại.'
            }, status=status.HTTP_400_BAD_REQUEST)
            
        cart_item = CartItem.objects.filter(user=request.user, variant=variant).first()
        current_qty = cart_item.quantity if cart_item else 0
        if current_qty + quantity > variant.stock:
            return Response({
                'error': f'Không thể thêm. Số lượng trong giỏ hàng vượt quá tồn kho của Size {size} (Còn lại: {variant.stock} sản phẩm).'
            }, status=status.HTTP_400_BAD_REQUEST)
            
        cart_item, created = CartItem.objects.get_or_create(
            user=request.user,
            variant=variant,
            defaults={'quantity': quantity}
        )
        if not created:
            cart_item.quantity += quantity
            cart_item.save()
            
        return Response({'message': 'Đã cập nhật giỏ hàng!'}, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def add_multiple_to_cart_api(request):
    try:
        items_data = request.data
        if not isinstance(items_data, list):
            return Response({'error': 'Dữ liệu đầu vào phải là một mảng (array).'}, status=status.HTTP_400_BAD_REQUEST)

        # Xóa giỏ hàng cũ trước khi đồng bộ (để đồng bộ chính xác từ local)
        CartItem.objects.filter(user=request.user).delete()

        synced_count = 0
        for item_data in items_data:
            product_id = item_data.get('product_id')
            size = int(item_data.get('size', 40))
            quantity = int(item_data.get('quantity', 1))
            color = item_data.get('color', None)

            if quantity <= 0:
                continue
            
            product = Product.objects.filter(id=product_id).first()
            if not product:
                continue
            
            variant_qs = ProductVariant.objects.filter(product=product, size=size)
            if color:
                variant_qs = variant_qs.filter(color=color)
                
            variant = variant_qs.first()
            if not variant or variant.stock <= 0:
                continue
                
            # Giới hạn số lượng đồng bộ không được vượt quá số lượng tồn kho
            cart_item, created = CartItem.objects.get_or_create(
                user=request.user,
                variant=variant,
                defaults={'quantity': min(quantity, variant.stock)}
            )
            if not created:
                cart_item.quantity = min(cart_item.quantity + quantity, variant.stock)
                cart_item.save()
            synced_count += 1
                
        return Response({'message': f'Đã cập nhật thành công {synced_count} sản phẩm!'}, status=status.HTTP_200_OK)
    except Exception as e:
        return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

# === API ĐƠN HÀNG (THEO USER & KIỂM TRA TỒN KHO) ===
class OrderListAPIView(generics.ListAPIView):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        if self.request.user.is_staff:
            return Order.objects.all().order_by('-created_at')
        return Order.objects.filter(user=self.request.user).order_by('-created_at')

class OrderDetailAPIView(generics.RetrieveUpdateAPIView):
    serializer_class = OrderSerializer
    permission_classes = [IsAuthenticated]

    def get_permissions(self):
        if self.request.method in ('PUT', 'PATCH'):
            return [IsAdminOrReadOnly()]
        return [IsAuthenticated()]

    def get_queryset(self):
        if self.request.user.is_staff:
            return Order.objects.all()
        return Order.objects.filter(user=self.request.user)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def checkout(request):
    cart_items = list(CartItem.objects.select_related('variant', 'variant__product').filter(user=request.user))
    if not cart_items:
        return Response({'error': 'Giỏ hàng trống'}, status=status.HTTP_400_BAD_REQUEST)

    # Khóa các bản ghi tồn kho trong transaction để tránh mua vượt kho khi có nhiều đơn đồng thời
    variant_ids = [item.variant_id for item in cart_items]
    locked_variants = {
        v.id: v for v in ProductVariant.objects.select_for_update().select_related('product').filter(id__in=variant_ids)
    }
        
    # Kiểm tra tồn kho trước khi đặt hàng
    for item in cart_items:
        if item.quantity <= 0:
            return Response({'error': 'Số lượng sản phẩm trong giỏ hàng không hợp lệ.'}, status=status.HTTP_400_BAD_REQUEST)
        variant = locked_variants[item.variant_id]
        if variant.stock < item.quantity:
            return Response({
                'error': f'Sản phẩm {variant.product.name} (Size {variant.size}) chỉ còn {variant.stock} sản phẩm trong kho.'
            }, status=status.HTTP_400_BAD_REQUEST)
            
    total_price = sum(locked_variants[item.variant_id].product.price * item.quantity for item in cart_items)
    
    order = Order.objects.create(
        user=request.user,
        total_price=total_price,
        status=1
    )
    
    # Tạo chi tiết đơn hàng và trừ kho
    for item in cart_items:
        variant = locked_variants[item.variant_id]
        OrderItem.objects.create(
            order=order,
            variant=variant,
            price=variant.product.price,
            quantity=item.quantity
        )
        variant.stock -= item.quantity
        variant.save()
        
    CartItem.objects.filter(user=request.user).delete()
    
    return Response({'message': 'Đặt hàng thành công!', 'order_id': order.id}, status=status.HTTP_201_CREATED)

# === API ĐÁNH GIÁ (REVIEW) ===
class ReviewListCreateAPIView(generics.ListCreateAPIView):
    serializer_class = ReviewSerializer
    
    def get_permissions(self):
        if self.request.method == 'POST':
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_queryset(self):
        product_id = self.request.query_params.get('product_id')
        if product_id:
            return Review.objects.filter(product_id=product_id).order_by('-created_at')
        return Review.objects.all().order_by('-created_at')

    def perform_create(self, serializer):
        from rest_framework.exceptions import ValidationError
        product = serializer.validated_data.get('product')
        
        # Tìm một OrderItem hợp lệ (đơn chưa bị hủy) của sản phẩm này chưa từng được đánh giá
        unreviewed_item = OrderItem.objects.filter(
            order__user=self.request.user,
            variant__product=product,
            review__isnull=True
        ).exclude(order__status=4).first()
        
        if not unreviewed_item:
            raise ValidationError("Bạn không có lượt đánh giá nào còn trống cho sản phẩm này. Hãy mua thêm để tiếp tục đánh giá!")
            
        serializer.save(user=self.request.user, order_item=unreviewed_item)

from rest_framework_simplejwt.views import TokenObtainPairView
from .serializers import MyTokenObtainPairSerializer

class MyTokenObtainPairView(TokenObtainPairView):
    serializer_class = MyTokenObtainPairSerializer
