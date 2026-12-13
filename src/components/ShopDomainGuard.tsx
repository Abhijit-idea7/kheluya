import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { moveShopToMainSite } from '@/lib/shopDomain';

/** When someone on kheluya.in taps their way into the shop (menu, cart, a product), continue on chalakheluya.com. */
export default function ShopDomainGuard() {
  const { pathname } = useLocation();
  useEffect(() => {
    moveShopToMainSite(pathname);
  }, [pathname]);
  return null;
}
