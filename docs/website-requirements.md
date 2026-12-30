# Ayusokti website requirements and product brief

## Brand and public experience
- Brand/domain: Ayusokti — https://www.ayusokti.com
- Visual direction: premium herbal/natural wellness; black, ash, gold and deep green.
- Preserve the working live site while restoring source. Never point production at an incomplete recovery repository.
- Homepage sections: hero video, problem cards, ingredients, solution video with audio, product section, order flow, success stories and footer.
- Product artwork must remain fully visible (no crop); remove dark gradients/overlays. Keep only the “অর্ডার করুন” button at the bottom of the product image.

## Customer ordering and profile
- Cash on delivery is the primary payment flow.
- Order form captures customer name, Bangladesh mobile number, complete delivery address and district/thana/area required by courier.
- Orders are grouped by phone number into one customer profile; phone-only sign-in, no OTP.
- Save name, phone, address and optional GPS coordinates; order confirmation returns invoice and customer session.
- Customer dashboard: profile/address, order history, courier status and support chat.

## Admin and operations
- Admin/sub-admin roles with permission-based access; orders, clients, staff, product catalogue, content/settings, reports, audit logs, chat, courier, partner and verification operations.
- Website content, logo/favicon, hero video, product background, problem cards, ingredients and labels are editable through stored settings.
- Steadfast courier booking/tracking and webhook status sync.
- Product verification: admin adds multiple phone numbers, system creates shareable token links; public /verify flow confirms authentic records.

## Partner programme
- Partner status: pending/active/suspended; admin verification.
- First delivered referral order activates commission eligibility but earns no commission; later eligible delivered orders earn 20% of product price per the requested business rule.
- Withdrawal requests are reviewed by admin; partner messaging is supported.

## Known implementation cautions
- Some backend code still contains legacy Luxiva identifiers and labels; branding cleanup must not blindly rename database/auth identifiers.
- Vercel project deployment metadata and verified working production alias are not aligned. Do not deploy this repository until frontend source, serverless routes, assets, environment-variable names and build settings are reconciled.
- No secret values, customer PII, passwords, service-role keys, courier keys or webhook tokens belong in Git.
