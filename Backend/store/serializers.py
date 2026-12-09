import json
from rest_framework import serializers
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import ProtectedError
from .models import Product, ProductVariant, CartItem, Order, OrderItem, Review

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ('username', 'password', 'email', 'first_name', 'last_name')

    def validate_password(self, value):
        try:
            validate_password(value)
        except DjangoValidationError as e:
            raise serializers.ValidationError(list(e.messages))
        return value

    def create(self, validated_data):
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password'],
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', '')
        )
        return user

class ProductVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = ['id', 'color', 'size', 'stock']

class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, read_only=True)
    sizes = serializers.CharField(required=False)
    quantity = serializers.IntegerField(required=False, min_value=0)
    size_stocks = serializers.CharField(required=False, write_only=True)
    has_purchased = serializers.SerializerMethodField(read_only=True)
    has_history = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Product
        fields = ['id', 'name', 'brand', 'price', 'description', 'image', 'sizes', 'quantity', 'variants', 'has_purchased', 'has_history', 'size_stocks']

    def validate_price(self, value):
        if value < 0:
            raise serializers.ValidationError("Giá sản phẩm không được nhỏ hơn 0.")
        return value

    def get_has_purchased(self, obj):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated:
            # Kiểm tra xem người dùng có đơn hàng hợp lệ (chưa hủy) nào của sản phẩm này chưa được đánh giá không
            return OrderItem.objects.filter(
                order__user=request.user,
                variant__product=obj,
                review__isnull=True
            ).exclude(order__status=4).exists()
        return False

    def get_has_history(self, obj):
        request = self.context.get('request')
        if request and request.user and request.user.is_authenticated:
            # Kiểm tra xem người dùng đã từng mua sản phẩm này chưa (loại trừ đơn đã hủy)
            return OrderItem.objects.filter(
                order__user=request.user,
                variant__product=obj
            ).exclude(order__status=4).exists()
        return False

    def create(self, validated_data):
        sizes_str = validated_data.pop('sizes', '39,40,41,42,43,44,45')
        qty = max(0, validated_data.pop('quantity', 0))
        size_stocks_str = validated_data.pop('size_stocks', None)
        
        product = Product.objects.create(**validated_data)
        
        try:
            sizes_list = list(dict.fromkeys(int(s.strip()) for s in sizes_str.split(',') if s.strip().isdigit()))
        except Exception:
            sizes_list = []
            
        if not sizes_list:
            sizes_list = [39, 40, 41, 42, 43, 44, 45]
            
        size_stocks = {}
        if size_stocks_str:
            try:
                raw_stocks = json.loads(size_stocks_str)
                size_stocks = {int(k): max(0, int(v)) for k, v in raw_stocks.items()}
            except Exception:
                size_stocks = {}
                
        for i, size in enumerate(sizes_list):
            if size in size_stocks:
                stock = size_stocks[size]
            else:
                num_sizes = len(sizes_list)
                stock_per_size = qty // num_sizes if num_sizes > 0 else 0
                remainder = qty % num_sizes if num_sizes > 0 else 0
                stock = stock_per_size + (remainder if i == 0 else 0)
            ProductVariant.objects.create(product=product, size=size, stock=stock)
            
        return product

    def update(self, instance, validated_data):
        sizes_str = validated_data.pop('sizes', None)
        qty = validated_data.pop('quantity', None)
        size_stocks_str = validated_data.pop('size_stocks', None)
        
        # Parse size stocks mapping if provided
        size_stocks = {}
        if size_stocks_str:
            try:
                raw_stocks = json.loads(size_stocks_str)
                size_stocks = {int(k): max(0, int(v)) for k, v in raw_stocks.items()}
            except Exception:
                size_stocks = {}
                
        # Update variants if sizes, quantity, or size_stocks are modified
        if sizes_str is not None or qty is not None or size_stocks_str is not None:
            if sizes_str is None:
                sizes_list = list(instance.variants.values_list('size', flat=True).distinct())
            else:
                try:
                    sizes_list = list(dict.fromkeys(int(s.strip()) for s in sizes_str.split(',') if s.strip().isdigit()))
                except Exception:
                    sizes_list = []
                    
            if not sizes_list:
                if size_stocks:
                    sizes_list = list(size_stocks.keys())
                else:
                    sizes_list = [39, 40, 41, 42, 43, 44, 45]
                    
            # Kiểm tra các size bị bỏ đi xem có đang gắn với đơn hàng nào không (tránh crash ProtectedError 500)
            variants_to_remove = instance.variants.exclude(size__in=sizes_list)
            protected_sizes = []
            for v in variants_to_remove:
                if OrderItem.objects.filter(variant=v).exists():
                    protected_sizes.append(str(v.size))
            if protected_sizes:
                raise serializers.ValidationError({
                    "sizes": f"Không thể xóa size {', '.join(protected_sizes)} vì đã có đơn hàng liên kết. Hãy giữ lại size này và đặt tồn kho về 0!"
                })

            for attr, value in validated_data.items():
                setattr(instance, attr, value)
            instance.save()

            try:
                variants_to_remove.delete()
            except ProtectedError:
                raise serializers.ValidationError({
                    "sizes": "Không thể xóa một số kích cỡ vì đã có đơn hàng liên kết. Hãy đặt tồn kho về 0 thay vì xóa!"
                })
            
            if size_stocks_str is not None:
                for size in sizes_list:
                    stock = max(0, size_stocks.get(size, 0))
                    variant, created = ProductVariant.objects.get_or_create(product=instance, size=size)
                    variant.stock = stock
                    variant.save()
            else:
                # Fallback to splitting total qty if no size_stocks provided
                if qty is None:
                    qty = sum(v.stock for v in instance.variants.all())
                qty = max(0, qty)
                num_sizes = len(sizes_list)
                stock_per_size = qty // num_sizes if num_sizes > 0 else 0
                remainder = qty % num_sizes if num_sizes > 0 else 0
                for i, size in enumerate(sizes_list):
                    variant, created = ProductVariant.objects.get_or_create(product=instance, size=size)
                    variant.stock = stock_per_size + (remainder if i == 0 else 0)
                    variant.save()
        else:
            for attr, value in validated_data.items():
                setattr(instance, attr, value)
            instance.save()
                    
        return instance

class CartItemSerializer(serializers.ModelSerializer):
    product = serializers.IntegerField(source='variant.product.id', read_only=True)
    size = serializers.IntegerField(source='variant.size', read_only=True)
    color = serializers.CharField(source='variant.color', read_only=True)
    product_name = serializers.CharField(source='variant.product.name', read_only=True)
    product_price = serializers.DecimalField(source='variant.product.price', max_digits=12, decimal_places=0, read_only=True)
    product_image = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = CartItem
        fields = ['id', 'product', 'size', 'color', 'quantity', 'added_at', 'product_name', 'product_price', 'product_image']

    def get_product_image(self, obj):
        if obj.variant.product.image:
            request = self.context.get('request')
            if request is not None:
                return request.build_absolute_uri(obj.variant.product.image.url)
            return f"http://localhost:8000{obj.variant.product.image.url}"
        return None

class OrderItemSerializer(serializers.ModelSerializer):
    product = serializers.IntegerField(source='variant.product.id', read_only=True)
    product_name = serializers.CharField(source='variant.product.name', read_only=True)
    size = serializers.IntegerField(source='variant.size', read_only=True)
    color = serializers.CharField(source='variant.color', read_only=True)

    class Meta:
        model = OrderItem
        fields = ['product', 'product_name', 'price', 'quantity', 'size', 'color']

class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    user = serializers.CharField(source='user.username', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Order
        fields = ['id', 'user', 'total_price', 'status', 'status_display', 'created_at', 'delivery_date', 'items']
        read_only_fields = ['id', 'user', 'total_price', 'created_at', 'items']

class ReviewSerializer(serializers.ModelSerializer):
    user = serializers.CharField(source='user.username', read_only=True)
    stars = serializers.IntegerField(min_value=1, max_value=5)

    class Meta:
        model = Review
        fields = ['id', 'user', 'product', 'stars', 'comment', 'created_at']

from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

class MyTokenObtainPairSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        data = super().validate(attrs)
        data['username'] = self.user.username
        data['is_staff'] = self.user.is_staff
        data['is_superuser'] = self.user.is_superuser
        return data
