import api from './axiosConfig';

export const fetchnewArrivalsProductsData = async (gender?: string, lat?: number, lng?: number) => {
    try {
        const res = await api.get('user/products/newArrivals', {
            params: { gender, lat, lng }
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export const fetchTrendingProductsData = async (gender?: string, lat?: number, lng?: number) => {
    try {
        const res = await api.get('user/products/trending', {
            params: { gender, lat, lng }
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export const fetchRecommendedProductsData = async (
    gender?: string, 
    lat?: number, 
    lng?: number, 
    productIds?: string[], 
    limit?: number
) => {
    try {
        const params: Record<string, any> = {};
        if (gender && gender !== 'All') params.gender = gender;
        if (lat !== undefined && lat !== null) params.lat = lat;
        if (lng !== undefined && lng !== null) params.lng = lng;
        if (productIds && productIds.length > 0) params.productIds = productIds.join(',');
        if (limit) params.limit = limit;

        const res = await api.get('user/products/recommended', { params });
        return res.data;
    } catch (error) {
        // Auth errors are ignored gracefully
        throw error;
    }
};

export const fetchBanners = async () => {
    try {
        const res = await api.get('user/banners');
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export const productDetailPage = async (id: string, lat?: number, lng?: number) => {
    try {
        const response = await api.get(`user/products/${id}`, {
            params: { lat, lng }
        });
        return response.data;
    } catch (error) {
        console.error('Error fetching product:', error);
        throw error;
    }
};

export const fetchFilteredProducts = async (filters: {
    search?: string;
    page?: number;
    limit?: number;
    gender?: string;
    deliveryMode?: 'tryAndBuy' | 'courier' | null;
    priceRange?: number[];
    selectedCategoryIds?: string[];
    subCategoryIds?: string[];
    selectedColors?: string[];
    selectedStores?: string[];
    selectedSizes?: string[];
    sortBy?: string;
    collectionId?: string;
    lat?: number;
    lng?: number;
}) => {
    try {
        const res = await api.post('user/products/filtered', filters);
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

/**
 * Fetch available sizes across active inventory
 */
export const fetchAvailableSizes = async (): Promise<string[]> => {
    try {
        const res = await api.get('user/products/sizes');
        return res.data?.sizes || [];
    } catch (error) {
        return [];
    }
};

/**
 * Fetch search suggestions (autocomplete) from backend.
 * Returns { suggestions: [{ text, type }] }
 */
export const fetchSearchSuggestions = async (query: string) => {
    try {
        const res = await api.get('user/products/search-suggestions', {
            params: { q: query }
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

/**
 * Fetch products from courier-enabled merchants (no distance limit)
 */
export const fetchCourierProducts = async (gender?: string, page: number = 1, lat?: number, lng?: number) => {
    try {
        const res = await api.get('user/products/courier', {
            params: { gender, page, limit: 20, lat, lng },
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export const fetchRelatedProducts = async (id: string, lat?: number, lng?: number, gender?: string) => {
    try {
        const res = await api.get(`user/products/${id}/related`, {
            params: { lat, lng, gender }
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export const fetchProductsByCollection = async (merchantId: string, collectionId: string, lat?: number, lng?: number) => {
    try {
        const res = await api.get('user/products/collection', {
            params: { merchantId, collectionId, lat, lng }
        });
        return res.data;
    } catch (error) {
    // Auth errors are ignored gracefully
        throw error;
    }
};

export interface MerchantProductsQueryOptions {
    page?: number;
    limit?: number;
    brandId?: string | null;
    brandName?: string | null;
    category?: string | null;
    priceRange?: string | null;
    sortBy?: string | null;
}

export const fetchProductsByMerchant = async (
    merchantId: string,
    lat?: number,
    lng?: number,
    gender?: string,
    options?: MerchantProductsQueryOptions
) => {
    try {
        const params: Record<string, any> = { lat, lng };
        if (gender && gender !== 'All') {
            params.gender = gender;
        }
        if (options?.page !== undefined) params.page = options.page;
        if (options?.limit !== undefined) params.limit = options.limit;
        if (options?.brandId) params.brandId = options.brandId;
        if (options?.brandName) params.brandName = options.brandName;
        if (options?.category && options.category !== 'All Items') params.category = options.category;
        if (options?.priceRange) params.priceRange = options.priceRange;
        if (options?.sortBy && options.sortBy !== 'relevance') params.sortBy = options.sortBy;

        const res = await api.get(`user/products/merchant/${merchantId}`, {
            params
        });
        return res.data;
    } catch (error: any) {
        if (error?.response?.status !== 404) {
            console.error('Error fetching merchant products:', error);
        }
        throw error;
    }
};

export const fetchWarehouseProducts = async (gender?: string, page: number = 1, lat?: number, lng?: number) => {
    try {
        const res = await api.get('user/warehouse/products', {
            params: { gender, page, limit: 30, lat, lng }
        });
        return res.data;
    } catch (error) {
        console.error('Error fetching warehouse products:', error);
        throw error;
    }
};

export const fetchWarehouseMerchants = async (lat?: number, lng?: number, gender?: string) => {
    try {
        const params: Record<string, any> = { lat, lng };
        if (gender && gender !== 'All') {
            params.gender = gender;
        }
        const res = await api.get('user/warehouse/merchants', {
            params
        });
        return res.data;
    } catch (error) {
        console.error('Error fetching warehouse merchants:', error);
        throw error;
    }
};
