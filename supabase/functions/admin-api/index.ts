import { createClient } from "npm:@supabase/supabase-js@2.76.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PUBLIC_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? SERVICE_KEY;
const ADMIN_EMAIL_SUFFIX = "@luxiva.local";
const ALL_PERMISSIONS = [
  "orders.view", "orders.update", "orders.archive",
  "clients.view", "clients.manage", "staff.manage", "chat.manage",
  "courier.book", "courier.settings", "products.manage",
  "reports.view", "audit.view", "site.content", "partners.manage"
];
const SITE_CONTENT_KEYS = [
  "site_name", "site_tagline", "site_logo_url", "site_favicon_url", "site_hero_video_url", "site_product_background_url",
  "site_hero_eyebrow", "site_hero_title", "site_hero_description",
  "site_problem_title", "site_problem_description", "site_problem_root_heading", "site_problem_root_description", "site_problem_cards", "site_ingredients",
  "site_solution_eyebrow", "site_solution_title", "site_solution_description",
  "site_badge_selected_label", "site_badge_care_label", "site_badge_order_label"
];
function readSiteValue(row: any) {
  return row?.setting_value && Object.prototype.hasOwnProperty.call(row.setting_value, "value")
    ? row.setting_value.value : row?.setting_value;
}
async function readSiteContent() {
  const { data, error } = await admin.from("store_settings").select("setting_key,setting_value")
    .in("setting_key", SITE_CONTENT_KEYS);
  if (error) throw error;
  const content: Record<string, any> = {};
  for (const row of data ?? []) content[row.setting_key] = readSiteValue(row);
  return content;
}
async function issueCustomerSessionForProfile(customerProfile: any) {
  const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(customerProfile.id);
  if (authUserError || !authUserData?.user?.email) throw new Error("এই customer account-এর Auth profile পাওয়া যায়নি।");
  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email: authUserData.user.email });
  if (linkError) throw linkError;
  const tokenHash = linkData?.properties?.hashed_token;
  if (!tokenHash) throw new Error("Customer session তৈরি করা যায়নি।");
  const publicAuth = createClient(SUPABASE_URL, PUBLIC_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: verified, error: verifyError } = await publicAuth.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (verifyError || !verified?.session) throw verifyError ?? new Error("Customer session verify হয়নি।");
  return verified.session;
}

const VALID_STATUSES = ["new","confirmed","processing","booked","shipped","delivered","cancelled","returned","hold"];
const VALID_PAYMENT = ["unpaid","paid","partial","refunded"];
const TRACKING_STATUS_TO_ORDER: Record<string, string> = {
  delivered: "delivered", complete: "delivered", completed: "delivered",
  cancelled: "cancelled", canceled: "cancelled",
  returned: "returned", return: "returned",
  hold: "hold"
};
const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}
function fail(message: string, status = 400) { return reply({ error: message }, status); }
function clean(value: unknown, max = 500) { return String(value ?? "").trim().slice(0, max); }
function usernameValid(value: string) { return /^[a-zA-Z0-9_.-]{3,32}$/.test(value); }
function phone11(value: string) {
  let n = String(value ?? "").replace(/\D/g, "");
  if (n.startsWith("880") && n.length === 13) n = "0" + n.slice(3);
  return n;
}
async function sha256(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}
async function audit(actor: any, action: string, entityType = "", entityId = "", details: any = {}) {
  await admin.from("audit_logs").insert({
    actor_user_id: actor?.user_id ?? null, actor_username: actor?.username ?? "system",
    action, entity_type: entityType, entity_id: String(entityId ?? ""), details
  });
}
function hasPermission(profile: any, permission: string) {
  return profile?.role === "admin" || (Array.isArray(profile?.permissions) && profile.permissions.includes(permission));
}
async function getCourierCredentials() {
  const { data, error } = await admin.rpc("get_steadfast_credentials");
  if (error) throw new Error("Steadfast credentials are not configured");
  const record = Array.isArray(data) ? data[0] : data;
  if (!record?.api_key || !record?.secret_key) throw new Error("Steadfast credentials are not configured");
  return record;
}
async function steadfastFetch(path: string, credentials: any, method = "GET", body?: any) {
  const response = await fetch("https://portal.packzy.com/api/v1" + path, {
    method,
    headers: {
      "Api-Key": credentials.api_key, "Secret-Key": credentials.secret_key,
      "Accept": "application/json",
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(20000)
  });
  const text = await response.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!response.ok) throw new Error(String(data?.message || data?.error || data?.raw || ("Steadfast HTTP " + response.status)).slice(0, 500));
  return data;
}
async function handleBootstrap(body: any) {
  const setupCode = clean(body.setup_code, 200);
  const password = String(body.password ?? "");
  if (!setupCode || !password) return fail("Setup code and password are required", 400);
  const { data: admins, error: lookupError } = await admin.from("staff_profiles").select("user_id").eq("role", "admin").limit(1);
  if (lookupError) return fail("Unable to check admin setup", 500);
  if (admins?.length) return fail("Admin account has already been initialized", 409);
  const digest = await sha256(setupCode);
  const { data: tokenRow } = await admin.from("admin_bootstrap_tokens").select("id,token_hash,expires_at,used_at").eq("id", "initial-admin").maybeSingle();
  if (!tokenRow || tokenRow.used_at || new Date(tokenRow.expires_at).getTime() <= Date.now() || tokenRow.token_hash !== digest) {
    return fail("Setup code is invalid, expired, or already used", 401);
  }
  const { data: consumed } = await admin.from("admin_bootstrap_tokens").update({ used_at: new Date().toISOString() })
    .eq("id", "initial-admin").eq("token_hash", digest).is("used_at", null)
    .gt("expires_at", new Date().toISOString()).select("id").maybeSingle();
  if (!consumed) return fail("Setup code has already been used", 409);
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: "admin" + ADMIN_EMAIL_SUFFIX, password, email_confirm: true,
    user_metadata: { username: "admin", display_name: "Luxiva Administrator" }
  });
  if (createError || !created.user) {
    await admin.from("admin_bootstrap_tokens").update({ used_at: null }).eq("id", "initial-admin").eq("token_hash", digest);
    return fail(createError?.message ?? "Could not create admin account", 400);
  }
  const { error: profileError } = await admin.from("staff_profiles").insert({
    user_id: created.user.id, username: "admin", display_name: "Administrator",
    role: "admin", permissions: ALL_PERMISSIONS, is_active: true
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    await admin.from("admin_bootstrap_tokens").update({ used_at: null }).eq("id", "initial-admin").eq("token_hash", digest);
    return fail("Could not finish admin profile setup", 500);
  }
  await audit({ user_id: created.user.id, username: "admin" }, "admin.bootstrap", "staff", created.user.id);
  return reply({ success: true, username: "admin", message: "Admin account created. Sign in with username admin and the password you just set." });
}


function normalizeVerifiedProductPhone(value: unknown): string {
  const raw = String(value ?? "").trim().replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)));
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00880")) digits = digits.slice(2);
  if (digits.startsWith("880") && digits.length === 13) digits = "0" + digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("1")) digits = "0" + digits;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : "";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return fail("Method not allowed", 405);
  let body: any;
  try { body = await req.json(); } catch { return fail("Invalid JSON body", 400); }
  const action = clean(body.action, 80);
  if (action === "bootstrap") {
    try { return await handleBootstrap(body); }
    catch (error) { return fail(error instanceof Error ? error.message : "Bootstrap failed", 500); }
  }

  if (action === "public-content") {
    try { return reply({ content: await readSiteContent() }); }
    catch { return fail("Website content is temporarily unavailable", 503); }
  }

  if (action === "public-product") {
    const [{ data: product, error: productError }, { data: setting, error: settingError }] = await Promise.all([
      admin.from("products").select("name,slug,description,price").eq("is_active", true).order("created_at", { ascending: true }).limit(1).maybeSingle(),
      admin.from("store_settings").select("setting_value").eq("setting_key", "shipping_charge").maybeSingle()
    ]);
    if (productError || settingError) return fail("Product details are temporarily unavailable", 503);
    return reply({
      product: product ?? null,
      shipping_charge: Number(setting?.setting_value?.amount ?? 80)
    });
  }


  // Public website order submission. The database trigger calculates totals and links the client.
  if (action === "public-order") {
    try {
      const input = body.order && typeof body.order === "object" ? body.order : body;
      const customerName = clean(input.customer_name, 120);
      const phone = phone11(input.phone);
      const address = clean(input.address, 1000);
      const district = clean(input.district, 100);
      const thana = clean(input.thana, 100);
      const area = clean(input.area, 120);
      const quantity = Number(input.quantity);
      const paymentMethod = clean(input.payment_method, 40);
      const latRaw = input.latitude ?? input.delivery_latitude;
      const lonRaw = input.longitude ?? input.delivery_longitude;
      const hasLat = latRaw !== undefined && latRaw !== null && latRaw !== "";
      const hasLon = lonRaw !== undefined && lonRaw !== null && lonRaw !== "";
      const latitude = hasLat ? Number(latRaw) : null;
      const longitude = hasLon ? Number(lonRaw) : null;

      if (customerName.length < 2) return fail("আপনার সম্পূর্ণ নাম লিখুন।", 400);
      if (phone.length !== 11 || !phone.startsWith("01") || !"3456789".includes(phone[2]) || !/^[0-9]+$/.test(phone)) return fail("সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।", 400);
      if (address.length < 8) return fail("সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন।", 400);
      if (!district || !thana || !area) return fail("জেলা, থানা/উপজেলা এবং এলাকা—Steadfast delivery address-এর সব তথ্য লিখুন।", 400);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) return fail("পণ্যের পরিমাণ সঠিক নয়।", 400);
      if (!["cash_on_delivery", "other"].includes(paymentMethod)) return fail("পেমেন্ট পদ্ধতি সঠিক নয়।", 400);
      if (hasLat !== hasLon) return fail("GPS location অসম্পূর্ণ। আবার location নির্বাচন করুন।", 400);
      if (hasLat && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude! < -90 || latitude! > 90 || longitude! < -180 || longitude! > 180)) {
        return fail("GPS location সঠিক নয়। আবার location নির্বাচন করুন।", 400);
      }

      const { data: order, error } = await admin.from("orders").insert({
        customer_name: customerName, phone, address, district, thana, area,
        quantity, payment_method: paymentMethod, source: "website",
        delivery_latitude: latitude, delivery_longitude: longitude,
        referral_code: clean(input.referral_code, 32).toUpperCase() || null
      }).select("id,invoice,total,status").single();
      if (error) throw error;

      const phoneE164 = "+880" + phone.slice(1);
      const phoneVariants = [phoneE164, phone, "880" + phone.slice(1)];
      const { data: matchedProfile, error: lookupError } = await admin
        .from("customer_profiles").select("id,full_name,phone,address,address_type,location_latitude,location_longitude")
        .in("phone", phoneVariants).maybeSingle();
      if (lookupError) throw lookupError;

      let customerProfile = matchedProfile;
      if (customerProfile) {
        const profilePatch: any = {
          full_name: customerName,
          address,
          updated_at: new Date().toISOString()
        };
        if (hasLat) {
          profilePatch.location_latitude = latitude;
          profilePatch.location_longitude = longitude;
        }
        const { data: updatedProfile, error: updateProfileError } = await admin.from("customer_profiles")
          .update(profilePatch).eq("id", customerProfile.id)
          .select("id,full_name,phone,address,address_type,location_latitude,location_longitude").single();
        if (updateProfileError) throw updateProfileError;
        customerProfile = updatedProfile;
      } else {
        const email = "customer-" + phone + "@customers.luxiva.local";
        const password = crypto.randomUUID() + "Aa1!";
        const { data: created, error: createError } = await admin.auth.admin.createUser({
          email, password, email_confirm: true,
          user_metadata: { customer_phone: phoneE164, account_type: "customer" }
        });
        if (createError || !created?.user) throw createError ?? new Error("Customer account তৈরি হয়নি।");
        const { data: savedProfile, error: saveError } = await admin.from("customer_profiles").insert({
          id: created.user.id, full_name: customerName, phone: phoneE164,
          address, location_latitude: latitude, location_longitude: longitude
        }).select("id,full_name,phone,address,address_type,location_latitude,location_longitude").single();
        if (saveError) {
          await admin.auth.admin.deleteUser(created.user.id);
          throw saveError;
        }
        customerProfile = savedProfile;
      }

      const { error: profileOrderLinkError } = await admin.from("orders")
        .update({ customer_profile_id: customerProfile.id })
        .eq("id", order.id);
      if (profileOrderLinkError) throw profileOrderLinkError;

      const customerSession = await issueCustomerSessionForProfile(customerProfile);
      return reply({
        success: true,
        order: { invoice: order.invoice, total: order.total, status: order.status },
        customer: { profile: customerProfile, session: customerSession },
        message: "আপনার অর্ডার সফলভাবে জমা হয়েছে।"
      }, 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected order error";
      return fail("অর্ডার জমা করা যায়নি: " + message.slice(0, 300), 400);
    }
  }

  // Customer phone-only account flow. No SMS/email is sent; a server-issued
  // Supabase session is created after looking up the phone number.
  if (action === "customer.lookup" || action === "customer.create") {
    try {
      const digits = phone11(body.phone);
      if (!/^01\d{9}$/.test(digits)) return fail("সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।", 400);
      const phoneE164 = "+880" + digits.slice(1);
      const phoneVariants = [phoneE164, digits, "880" + digits.slice(1)];
      const { data: matchedProfile, error: lookupError } = await admin
        .from("customer_profiles")
        .select("id,full_name,phone,address,address_type,location_latitude,location_longitude")
        .in("phone", phoneVariants)
        .maybeSingle();
      if (lookupError) throw lookupError;

      const issueCustomerSession = async (profile: any) => {
        const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(profile.id);
        if (authUserError || !authUserData?.user?.email) {
          throw new Error("এই customer account-এর Auth profile পাওয়া যায়নি। Support-এর সঙ্গে যোগাযোগ করুন।");
        }
        const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
          type: "magiclink",
          email: authUserData.user.email
        });
        if (linkError) throw linkError;
        const tokenHash = linkData?.properties?.hashed_token;
        if (!tokenHash) throw new Error("Customer session তৈরি করা যায়নি।");
        const publicAuth = createClient(SUPABASE_URL, PUBLIC_KEY, {
          auth: { persistSession: false, autoRefreshToken: false }
        });
        const { data: verified, error: verifyError } = await publicAuth.auth.verifyOtp({
          token_hash: tokenHash,
          type: "email"
        });
        if (verifyError || !verified?.session) throw verifyError ?? new Error("Customer session verify হয়নি।");
        return { profile, session: verified.session };
      };

      if (action === "customer.lookup") {
        if (!matchedProfile) return reply({ exists: false });
        const result = await issueCustomerSession(matchedProfile);
        return reply({ exists: true, profile: result.profile, session: result.session });
      }

      const fullName = clean(body.full_name, 120);
      if (fullName.length < 2) return fail("সঠিক নাম লিখুন।", 400);
      if (matchedProfile) {
        const result = await issueCustomerSession(matchedProfile);
        return reply({ exists: true, profile: result.profile, session: result.session });
      }

      const email = "customer-" + digits + "@customers.luxiva.local";
      const password = crypto.randomUUID() + "Aa1!";
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { customer_phone: phoneE164, account_type: "customer" }
      });
      if (createError || !created?.user) throw createError ?? new Error("Customer account তৈরি হয়নি।");

      const { data: savedProfile, error: saveError } = await admin
        .from("customer_profiles")
        .insert({ id: created.user.id, full_name: fullName, phone: phoneE164 })
        .select("id,full_name,phone,address,address_type,location_latitude,location_longitude")
        .single();
      if (saveError) {
        await admin.auth.admin.deleteUser(created.user.id);
        throw saveError;
      }
      const result = await issueCustomerSession(savedProfile);
      return reply({ exists: true, profile: result.profile, session: result.session, created: true });
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Customer account service unavailable", 400);
    }
  }


  // Public product verification. The allowlist is managed by authorized admins only.
  if (action === "public.product.verify" || action === "public.product.verify.link") {
    try {
      let match: any = null;
      if (action === "public.product.verify") {
        const normalized = normalizeVerifiedProductPhone(body.phone);
        if (!normalized) return fail("সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।", 400);
        const { data, error } = await admin.from("verified_products")
          .select("id").eq("phone_normalized", normalized).eq("is_active", true).maybeSingle();
        if (error) throw error;
        match = data;
      } else {
        const token = clean(body.token, 100);
        if (!/^[0-9a-f-]{36}$/i.test(token)) {
          return reply({
            status: "not_verified", verified: false, label: "NOT VERIFIED",
            title: "এই প্রোডাক্টটি ভেরিফায়েড নয়!",
            message: "এই ভেরিফিকেশন লিংকটি সঠিক নয় অথবা আর সক্রিয় নেই।",
            note: "Ayusokti-এর অফিসিয়াল ওয়েবসাইট থেকে প্রোডাক্ট যাচাই করুন।"
          });
        }
        const { data, error } = await admin.from("verified_products")
          .select("id").eq("verification_token", token).eq("is_active", true).maybeSingle();
        if (error) throw error;
        match = data;
      }

      if (match) {
        return reply({
          status: "verified", verified: true, label: "AYUSOKTI AUTHENTIC",
          title: "এই প্রোডাক্টটি অথেন্টিক ও অরিজিনাল!",
          message: "এই নম্বর/ভেরিফিকেশন লিংকটি Ayusokti Admin কর্তৃক অনুমোদিত অরিজিনাল পণ্যের রেকর্ডের সঙ্গে মিলেছে।",
          note: "যাচাইটি Ayusokti-এর অনুমোদিত রেকর্ড নিশ্চিত করে। প্যাকেট বা পণ্য অদলবদল হয়েছে কি না, তা শুধু ফোন নম্বর বা লিংক দিয়ে শারীরিকভাবে পরীক্ষা করা যায় না।"
        });
      }
      return reply({
        status: "not_verified", verified: false, label: "NOT VERIFIED",
        title: "এই প্রোডাক্টটি ভেরিফায়েড নয়!",
        message: "এই নম্বর বা লিংকটি Ayusokti-এর অ্যাডমিন-অনুমোদিত অরিজিনাল পণ্যের তালিকায় নেই।",
        note: "কেনার আগে Ayusokti-এর সঙ্গে যোগাযোগ করে নিশ্চিত হয়ে নিন।"
      });
    } catch (error) {
      console.error("Public product verification failed:", error);
      return fail("এই মুহূর্তে যাচাই করা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।", 503);
    }
  }

  const authorization = req.headers.get("Authorization") ?? "";
  const jwt = authorization.replace(/^Bearer\s+/i, "");
  if (!jwt) return fail("Authentication required", 401);
  const userClient = createClient(SUPABASE_URL, PUBLIC_KEY, {
    global: { headers: { Authorization: "Bearer " + jwt } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: authData, error: authError } = await userClient.auth.getUser(jwt);
  if (authError || !authData.user) return fail("Session is invalid or expired", 401);
  // Product authenticity check: customer accounts can verify only their own registered phone;
  // staff accounts need orders.view. Only a minimal verification result is returned.
  if (action === "product.verify.phone") {
    try {
      const digits = phone11(body.phone);
      if (!/^01[3-9]\\d{8}$/.test(digits)) return fail("সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর লিখুন।", 400);
      const phoneVariants = [digits, "+880" + digits.slice(1), "880" + digits.slice(1)];
      const { data: customer, error: customerError } = await admin
        .from("customer_profiles").select("id,phone").eq("id", authData.user.id).maybeSingle();
      if (customerError) throw customerError;

      let staffActor: any = null;
      if (customer) {
        if (phone11(customer.phone) !== digits) return fail("নিরাপত্তার জন্য নিজের অ্যাকাউন্টে সংরক্ষিত নম্বরটিই যাচাই করুন।", 403);
      } else {
        const { data: staff, error: staffError } = await admin.from("staff_profiles")
          .select("user_id,username,role,permissions,is_active").eq("user_id", authData.user.id).maybeSingle();
        if (staffError) throw staffError;
        if (!staff || !staff.is_active || !hasPermission(staff, "orders.view")) return fail("এই যাচাই ব্যবহারের অনুমতি নেই।", 403);
        staffActor = { user_id: staff.user_id, username: staff.username, role: staff.role };
      }

      const { count: deliveredCount, error: deliveredError } = await admin.from("orders")
        .select("id", { count: "exact", head: true })
        .in("phone", phoneVariants).eq("status", "delivered").is("archived_at", null);
      if (deliveredError) throw deliveredError;

      if ((deliveredCount ?? 0) > 0) {
        if (staffActor) await audit(staffActor, "product.authenticity.verify", "customer_phone", digits, { result: "delivered_order_found" });
        return reply({
          status: "verified",
          verified: true,
          message: "অভিনন্দন! এই মোবাইল নম্বরের মাধ্যমে Ayusokti থেকে কেনা পণ্যের ডেলিভারি সম্পন্ন হওয়ার রেকর্ড পাওয়া গেছে। আমাদের সিস্টেমে এটি নিবন্ধিত অর্ডার হিসেবে যাচাই হয়েছে।",
          note: "এই যাচাই আমাদের অর্ডার রেকর্ড নিশ্চিত করে; প্যাকেট বা পণ্য অদলবদল হয়েছে কি না, তা শুধু ফোন নম্বর দিয়ে নিশ্চিত করা যায় না।"
        });
      }

      const { count: pendingCount, error: pendingError } = await admin.from("orders")
        .select("id", { count: "exact", head: true })
        .in("phone", phoneVariants).in("status", ["new", "confirmed", "processing", "booked", "shipped", "hold"])
        .is("archived_at", null);
      if (pendingError) throw pendingError;

      if ((pendingCount ?? 0) > 0) {
        if (staffActor) await audit(staffActor, "product.authenticity.verify", "customer_phone", digits, { result: "order_not_delivered" });
        return reply({
          status: "pending",
          verified: false,
          message: "এই নম্বরে Ayusokti-র অর্ডার রেকর্ড পাওয়া গেছে, তবে ডেলিভারি এখনো সম্পন্ন হয়নি। পণ্য হাতে পাওয়ার পর আবার যাচাই করুন।",
          note: "ডেলিভারি সম্পন্ন হওয়ার আগে পণ্যের সত্যতা নিশ্চিত করা যাচ্ছে না।"
        });
      }

      if (staffActor) await audit(staffActor, "product.authenticity.verify", "customer_phone", digits, { result: "no_order_record" });
      return reply({
        status: "not_found",
        verified: false,
        message: "এই মোবাইল নম্বরের সঙ্গে Ayusokti থেকে কোনো সম্পন্ন ক্রয়ের রেকর্ড মেলেনি। তাই এই নম্বর দিয়ে পণ্যটির সত্যতা যাচাই করা যাচ্ছে না।",
        note: "এটি একাই পণ্যটি নকল প্রমাণ করে না—অন্য নম্বর দিয়ে অর্ডার করা হয়ে থাকতে পারে। কেনার রসিদ বা বিক্রেতার তথ্য যাচাই করুন।"
      });
    } catch (error) {
      return fail(error instanceof Error ? error.message : "পণ্য যাচাই করা যায়নি।", 400);
    }
  }

  if (action.startsWith("partner.inbox.")) {
    try {
      const { data: partner, error: partnerError } = await admin.from("partners")
        .select("id,status,verified_at").eq("id", authData.user.id).maybeSingle();
      if (partnerError) throw partnerError;
      if (!partner) return fail("Partner account not found", 403);

      if (action === "partner.inbox.list") {
        const { error: markError } = await admin.from("partner_messages")
          .update({ read_at: new Date().toISOString() })
          .eq("partner_id", partner.id).eq("sender_role", "admin").is("read_at", null);
        if (markError) throw markError;
        const { data: messages, error } = await admin.from("partner_messages")
          .select("id,partner_id,broadcast_id,sender_role,sender_id,message,created_at,read_at")
          .eq("partner_id", partner.id).order("created_at", { ascending: true }).limit(300);
        if (error) throw error;
        return reply({ messages: messages ?? [], partner_status: partner.status, verified: partner.status === "active" && Boolean(partner.verified_at) });
      }

      if (action === "partner.inbox.send") {
        const message = clean(body.message, 4000);
        if (!message) return fail("মেসেজ লিখুন।", 400);
        const { data: saved, error } = await admin.from("partner_messages").insert({
          partner_id: partner.id, sender_role: "partner",
          sender_id: authData.user.id, message
        }).select("id,partner_id,sender_role,sender_id,message,created_at,read_at").single();
        if (error) throw error;
        return reply({ message: saved });
      }

      return fail("Unknown partner inbox action", 404);
    } catch (error) {
      return fail(error instanceof Error ? error.message : "Partner messaging unavailable", 400);
    }
  }
  if (action === "customer.location.save") {
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return fail("GPS location সঠিক নয়।", 400);
    }
    const { data: saved, error } = await admin.from("customer_profiles")
      .update({ location_latitude: latitude, location_longitude: longitude, updated_at: new Date().toISOString() })
      .eq("id", authData.user.id)
      .select("id,full_name,phone,address,address_type,location_latitude,location_longitude")
      .maybeSingle();
    if (error) throw error;
    if (!saved) return fail("Customer profile পাওয়া যায়নি।", 404);
    return reply({ success: true, profile: saved });
  }

  if (action === "customer.orders") {
    const { data: customerProfile, error: customerProfileError } = await admin
      .from("customer_profiles").select("id,phone").eq("id", authData.user.id).maybeSingle();
    if (customerProfileError) throw customerProfileError;
    if (!customerProfile) return fail("Customer profile পাওয়া যায়নি।", 404);
    const digits = phone11(customerProfile.phone);
    const phoneE164 = digits.length === 11 && digits.startsWith("01") ? "+880" + digits.slice(1) : String(customerProfile.phone ?? "");
    const variants = [phoneE164, digits, digits.startsWith("01") ? "880" + digits.slice(1) : digits];
    const orderFields = "id,invoice,product_name,quantity,total,status,courier_provider,courier_status,courier_tracking_code,created_at";
    const [profileOrdersResult, phoneOrdersResult] = await Promise.all([
      admin.from("orders").select(orderFields)
        .eq("customer_profile_id", customerProfile.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false }).limit(100),
      admin.from("orders").select(orderFields)
        .in("phone", variants)
        .is("archived_at", null)
        .order("created_at", { ascending: false }).limit(100)
    ]);
    if (profileOrdersResult.error) throw profileOrdersResult.error;
    if (phoneOrdersResult.error) throw phoneOrdersResult.error;
    const mergedOrders = new Map<string, any>();
    for (const order of [...(phoneOrdersResult.data ?? []), ...(profileOrdersResult.data ?? [])]) {
      mergedOrders.set(order.id, order);
    }
    const customerOrders = [...mergedOrders.values()]
      .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 100);
    return reply({ orders: customerOrders });
  }

  if (action === "customer.link-orders") {
    const verifiedPhone = String(authData.user.phone ?? "");
    if (!verifiedPhone || !authData.user.phone_confirmed_at) return fail("A verified phone number is required", 403);
    const suffix = verifiedPhone.replace(/\\D/g, "").slice(-10);
    if (suffix.length !== 10) return fail("Verified phone number is invalid", 400);
    const { data: guestOrders, error: guestError } = await admin.from("orders").select("id,phone").is("customer_id", null).limit(10000);
    if (guestError) throw guestError;
    const ids = (guestOrders ?? []).filter((o: any) => String(o.phone ?? "").replace(/\\D/g, "").endsWith(suffix)).map((o: any) => o.id);
    if (ids.length) {
      const { error: linkError } = await admin.from("orders").update({ customer_id: authData.user.id, updated_at: new Date().toISOString() }).in("id", ids).is("customer_id", null);
      if (linkError) throw linkError;
    }
    return reply({ success: true, linked: ids.length });
  }
  if (action === "customer.track") {
    const orderId = clean(body.order_id, 80);
    const { data: order, error: orderError } = await admin.from("orders").select("id,invoice,courier_provider,courier_status,customer_id").eq("id", orderId).maybeSingle();
    if (orderError) throw orderError;
    if (!order || order.customer_id !== authData.user.id) return fail("Order not found", 404);
    if (order.courier_provider !== "steadfast" || !order.invoice) return fail("Courier tracking is not available for this order yet", 409);
    const credentials = await getCourierCredentials();
    const response = await steadfastFetch("/status_by_invoice/" + encodeURIComponent(order.invoice), credentials);
    const result = response?.delivery_status ? response : (response?.data ?? response);
    const { error: updateError } = await admin.from("orders").update({ courier_status: result?.delivery_status ?? order.courier_status, courier_response: response, updated_at: new Date().toISOString() }).eq("id", orderId).eq("customer_id", authData.user.id);
    if (updateError) throw updateError;
    return reply({ tracking: result });
  }

  if (action.startsWith("customer.chat.")) {
    try {
      const { data: customer, error: customerError } = await admin.from("customer_profiles")
        .select("id,full_name,phone").eq("id", authData.user.id).maybeSingle();
      if (customerError) throw customerError;
      if (!customer) return fail("Customer profile পাওয়া যায়নি।", 404);
      if (action === "customer.chat.open") {
        let { data: conversation, error } = await admin.from("support_conversations").select("*")
          .eq("customer_id", authData.user.id).eq("status", "open")
          .order("last_message_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        if (!conversation) {
          const created = await admin.from("support_conversations").insert({
            customer_id: authData.user.id, customer_name: customer.full_name,
            customer_phone: customer.phone, status: "open"
          }).select("*").single();
          if (created.error) throw created.error;
          conversation = created.data;
        }
        return reply({ conversation });
      }
      const conversationId = clean(body.conversation_id, 80);
      const { data: conversation, error: conversationError } = await admin.from("support_conversations")
        .select("*").eq("id", conversationId).eq("customer_id", authData.user.id).maybeSingle();
      if (conversationError) throw conversationError;
      if (!conversation) return fail("Chat conversation পাওয়া যায়নি।", 404);
      if (action === "customer.chat.upload") {
        const contentType = clean(body.content_type, 120).toLowerCase();
        const fileName = clean(body.file_name, 180).replace(/[^a-zA-Z0-9._-]/g, "_");
        const size = Number(body.size || 0);
        const allowed = ["image/jpeg","image/png","image/webp","image/gif","application/pdf","text/plain","application/zip","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
        if (!allowed.includes(contentType)) return fail("এই file type support করা হচ্ছে না।", 415);
        if (!size || size < 1 || size > 20971520) return fail("ফাইল সর্বোচ্চ 20 MB হতে হবে।", 413);
        const ext = (fileName.split(".").pop() || "bin").slice(0,12);
        const path = conversationId + "/" + crypto.randomUUID() + "-" + ext;
        const { data, error } = await admin.storage.from("support-chat").createSignedUploadUrl(path, { upsert: false });
        if (error || !data?.token) throw error ?? new Error("Upload link তৈরি করা যায়নি।");
        return reply({ path, token: data.token });
      }
      if (action === "customer.chat.messages") {
        const { data: messages, error } = await admin.from("support_messages").select("*")
          .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(300);
        if (error) throw error;
        await admin.from("support_messages").update({ read_at: new Date().toISOString() })
          .eq("conversation_id", conversationId).eq("sender_role", "admin").is("read_at", null);
        const signed = await Promise.all((messages ?? []).map(async (m: any) => {
          if (!m.file_path) return m;
          const { data } = await admin.storage.from("support-chat").createSignedUrl(m.file_path, 3600);
          return { ...m, file_url: data?.signedUrl ?? null };
        }));
        return reply({ messages: signed, conversation });
      }
      if (action === "customer.chat.delete") {
        const messageId = clean(body.message_id, 80);
        const { data: message, error: messageError } = await admin.from("support_messages").select("id,file_path")
          .eq("id", messageId).eq("conversation_id", conversationId).maybeSingle();
        if (messageError) throw messageError;
        if (!message) return fail("Message not found", 404);
        if (message.file_path) {
          const { error: storageError } = await admin.storage.from("support-chat").remove([message.file_path]);
          if (storageError) throw storageError;
        }
        const { error: deleteError } = await admin.from("support_messages").delete().eq("id", messageId).eq("conversation_id", conversationId);
        if (deleteError) throw deleteError;
        const { data: latest, error: latestError } = await admin.from("support_messages").select("created_at")
          .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (latestError) throw latestError;
        await admin.from("support_conversations").update({ last_message_at: latest?.created_at ?? conversation.created_at ?? new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", conversationId);
        return reply({ success: true, deleted_for_everyone: true });
      }
      if (action === "customer.chat.send") {
        const bodyText = clean(body.message, 5000);
        const filePath = clean(body.file_path, 500);
        if (!bodyText && !filePath) return fail("মেসেজ লিখুন অথবা ফাইল যুক্ত করুন।");
        if (filePath && !filePath.startsWith(conversationId + "/")) return fail("Invalid file path", 403);
        const messageData = {
          conversation_id: conversationId, sender_id: authData.user.id,
          sender_role: "customer", sender_name: customer.full_name,
          body: bodyText, file_path: filePath || null,
          file_name: filePath ? clean(body.file_name, 180) : null,
          file_type: filePath ? clean(body.file_type, 120) : null,
          file_size: filePath ? Math.max(0, Number(body.file_size) || 0) : null
        };
        const { data: saved, error } = await admin.from("support_messages").insert(messageData).select("*").single();
        if (error) throw error;
        await admin.from("support_conversations").update({ last_message_at: saved.created_at, updated_at: new Date().toISOString() }).eq("id", conversationId);
        return reply({ message: saved });
      }
      return fail("Unknown customer chat action", 404);
    } catch (error) { return fail(error instanceof Error ? error.message : "Chat service unavailable", 400); }
  }
  const { data: profile, error: profileError } = await admin.from("staff_profiles").select("*").eq("user_id", authData.user.id).maybeSingle();
  if (profileError || !profile || !profile.is_active) return fail("This account is not authorized for the admin panel", 403);
  const actor = { user_id: profile.user_id, username: profile.username, role: profile.role };
  const requirePermission = (permission: string) => {
    if (!hasPermission(profile, permission)) throw new Error("Missing permission: " + permission);
  };

  try {
    switch (action) {
      case "partner.messages.list": {
        requirePermission("partners.manage");
        const partnerId = clean(body.partner_id, 80);
        let query = admin.from("partner_messages")
          .select("id,partner_id,broadcast_id,sender_role,sender_id,message,created_at,read_at")
          .order("created_at", { ascending: false }).limit(400);
        if (partnerId && partnerId !== "all") query = query.eq("partner_id", partnerId);
        const { data: messages, error } = await query;
        if (error) throw error;
        let mark = admin.from("partner_messages").update({ read_at: new Date().toISOString() })
          .eq("sender_role", "partner").is("read_at", null);
        if (partnerId && partnerId !== "all") mark = mark.eq("partner_id", partnerId);
        const { error: markError } = await mark;
        if (markError) throw markError;
        return reply({ messages: messages ?? [] });
      }
      case "partner.messages.send": {
        requirePermission("partners.manage");
        const partnerId = clean(body.partner_id, 80);
        const message = clean(body.message, 4000);
        if (!message) return fail("মেসেজ লিখুন।", 400);
        let recipients: string[] = [];
        if (!partnerId || partnerId === "all") {
          const { data: partners, error } = await admin.from("partners").select("id");
          if (error) throw error;
          recipients = (partners ?? []).map((p: any) => p.id);
        } else {
          const { data: partner, error } = await admin.from("partners").select("id").eq("id", partnerId).maybeSingle();
          if (error) throw error;
          if (!partner) return fail("Partner পাওয়া যায়নি।", 404);
          recipients = [partner.id];
        }
        if (!recipients.length) return fail("কোনো Partner account পাওয়া যায়নি।", 404);
        const broadcastId = recipients.length > 1 ? crypto.randomUUID() : null;
        const rows = recipients.map(id => ({
          partner_id: id, broadcast_id: broadcastId, sender_role: "admin",
          sender_id: actor.user_id, message
        }));
        const { data: saved, error } = await admin.from("partner_messages")
          .insert(rows).select("id,partner_id,broadcast_id,sender_role,sender_id,message,created_at,read_at");
        if (error) throw error;
        await audit(actor, "partner.messages.send", "partner_message", broadcastId ?? saved?.[0]?.id ?? "multiple", {
          recipients: recipients.length, partner_id: partnerId || "all", message_length: message.length
        });
        return reply({ success: true, sent: saved?.length ?? recipients.length, broadcast_id: broadcastId });
      }
      case "partners.list": {
        requirePermission("partners.manage");
        const [{ data: partners, error: pErr }, { data: withdrawals, error: wErr }] = await Promise.all([
          admin.from("partners").select("*").order("created_at", { ascending: false }),
          admin.from("partner_withdrawals").select("*").order("requested_at", { ascending: false })
        ]);
        if (pErr) throw pErr; if (wErr) throw wErr;
        const ids = (partners ?? []).map(p => p.id);
        const [{ data: profiles, error: prErr }, { data: commissions, error: cErr }] = await Promise.all([
          ids.length ? admin.from("customer_profiles").select("id,full_name,phone,address,created_at").in("id", ids) : Promise.resolve({data:[],error:null}),
          ids.length ? admin.from("partner_commissions").select("*").in("partner_id", ids).order("created_at",{ascending:false}) : Promise.resolve({data:[],error:null})
        ]);
        if (prErr) throw prErr; if (cErr) throw cErr;
        const byId = new Map((profiles ?? []).map(x => [x.id,x]));
        return reply({partners:(partners??[]).map(p=>({...p,customer_profile:byId.get(p.id)??null})),withdrawals:withdrawals??[],commissions:commissions??[]});
      }
      case "partner.withdrawal.process": {
        requirePermission("partners.manage");
        const id = clean(body.id, 80);
        const status = clean(body.status, 20);
        const note = clean(body.note, 1000);
        if (!["approved", "paid", "rejected"].includes(status)) return fail("Invalid withdrawal status");
        const { data: before, error: beforeError } = await admin
          .from("partner_withdrawals").select("id,status,partner_id,amount")
          .eq("id", id).maybeSingle();
        if (beforeError) throw beforeError;
        if (!before) return fail("Withdrawal request not found", 404);
        const currentStatus = String(before.status || "");
        const allowed = status === "approved"
          ? ["pending"]
          : ["pending", "approved"];
        if (!allowed.includes(currentStatus)) {
          return fail("এই রিকোয়েস্টটি ইতিমধ্যে প্রসেস করা হয়েছে বা এই ধাপে নেওয়া যাবে না।", 409);
        }
        const now = new Date().toISOString();
        const patch: any = {
          status,
          admin_note: note || null,
          approved_at: status === "approved" ? now : (before.status === "approved" ? undefined : null),
          approved_by: status === "approved" ? actor.user_id : (before.status === "approved" ? undefined : null),
          processed_at: status === "approved" ? null : now,
          processed_by: status === "approved" ? null : actor.user_id
        };
        if (patch.approved_at === undefined) delete patch.approved_at;
        if (patch.approved_by === undefined) delete patch.approved_by;
        const { data: processed, error } = await admin.from("partner_withdrawals")
          .update(patch).eq("id", id).eq("status", currentStatus)
          .select("*").maybeSingle();
        if (error) throw error;
        if (!processed) return fail("Withdrawal request changed by another admin. Refresh and try again.", 409);
        await audit(actor, "partner.withdrawal.process", "partner_withdrawal", id, {
          partner_id: before.partner_id, amount: before.amount,
          previous_status: currentStatus, status, note
        });
        return reply({ success: true, withdrawal: processed });
      }
      case "partner.status": {
        requirePermission("partners.manage");
        const id = clean(body.id, 80), status = clean(body.status, 20);
        if (!["active","suspended","pending"].includes(status)) return fail("Invalid partner status");
        const now = new Date().toISOString();
        const patch: any = { status, updated_at: now };
        if (status === "active") {
          patch.verified_at = now;
          patch.verified_by = actor.user_id;
        } else if (status === "pending") {
          patch.verified_at = null;
          patch.verified_by = null;
        }
        const { data, error } = await admin.from("partners").update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        await audit(actor, status === "active" ? "partner.verified" : "partner.status", "partner", id, {
          status, verified_at: data.verified_at ?? null
        });
        return reply({ partner: data });
      }


      case "chat.list": {
        requirePermission("chat.manage");
        const { data: conversations, error } = await admin.from("support_conversations").select("*")
          .order("last_message_at", { ascending: false }).limit(200);
        if (error) throw error;
        const ids = (conversations ?? []).map((c: any) => c.id);
        const { data: recentMessages, error: messagesError } = ids.length
          ? await admin.from("support_messages").select("*").in("conversation_id", ids).order("created_at", { ascending: false }).limit(500)
          : { data: [], error: null };
        if (messagesError) throw messagesError;
        const unreadRows = (recentMessages ?? []).filter((m: any) => m.sender_role === "customer" && !m.read_at);
        const latest = new Map();
        for (const m of recentMessages ?? []) if (!latest.has(m.conversation_id)) latest.set(m.conversation_id, m);
        return reply({ conversations: (conversations ?? []).map((c: any) => ({
          ...c, unread_count: unreadRows.filter((m: any) => m.conversation_id === c.id).length,
          latest_message: latest.get(c.id) ?? null
        })) });
      }
      case "chat.open-client": {
        requirePermission("chat.manage");
        const customerId = clean(body.customer_id, 80);
        if (!customerId) return fail("Customer ID missing", 400);
        const { data: customer, error: customerError } = await admin.from("customer_profiles")
          .select("id,full_name,phone").eq("id", customerId).maybeSingle();
        if (customerError) throw customerError;
        if (!customer) return fail("Customer profile not found", 404);
        let { data: conversation, error } = await admin.from("support_conversations").select("*")
          .eq("customer_id", customerId).eq("status", "open")
          .order("last_message_at", { ascending: false }).limit(1).maybeSingle();
        if (error) throw error;
        if (!conversation) {
          const created = await admin.from("support_conversations").insert({
            customer_id: customerId, customer_name: customer.full_name,
            customer_phone: customer.phone, status: "open"
          }).select("*").single();
          if (created.error) throw created.error;
          conversation = created.data;
        }
        await audit(actor, "chat.open_client", "support_conversation", conversation.id, { customer_id: customerId });
        return reply({ conversation });
      }
      case "chat.messages": {
        requirePermission("chat.manage");
        const conversationId = clean(body.conversation_id, 80);
        const { data: conversation, error: convError } = await admin.from("support_conversations").select("*").eq("id", conversationId).maybeSingle();
        if (convError) throw convError;
        if (!conversation) return fail("Conversation not found", 404);
        const { data: messages, error } = await admin.from("support_messages").select("*")
          .eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(300);
        if (error) throw error;
        await admin.from("support_messages").update({ read_at: new Date().toISOString() })
          .eq("conversation_id", conversationId).eq("sender_role", "customer").is("read_at", null);
        const signed = await Promise.all((messages ?? []).map(async (m: any) => {
          if (!m.file_path) return m;
          const { data } = await admin.storage.from("support-chat").createSignedUrl(m.file_path, 3600);
          return { ...m, file_url: data?.signedUrl ?? null };
        }));
        return reply({ messages: signed, conversation });
      }
      case "chat.upload": {
        requirePermission("chat.manage");
        const conversationId = clean(body.conversation_id, 80);
        const { data: conversation } = await admin.from("support_conversations").select("id").eq("id", conversationId).maybeSingle();
        if (!conversation) return fail("Conversation not found", 404);
        const contentType = clean(body.content_type, 120).toLowerCase();
        const fileName = clean(body.file_name, 180).replace(/[^a-zA-Z0-9._-]/g, "_");
        const size = Number(body.size || 0);
        const allowed = ["image/jpeg","image/png","image/webp","image/gif","application/pdf","text/plain","application/zip","application/msword","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.ms-excel","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];
        if (!allowed.includes(contentType)) return fail("এই file type support করা হচ্ছে না।", 415);
        if (!size || size < 1 || size > 20971520) return fail("ফাইল সর্বোচ্চ 20 MB হতে হবে।", 413);
        const ext = (fileName.split(".").pop() || "bin").slice(0,12);
        const path = conversationId + "/" + crypto.randomUUID() + "-" + ext;
        const { data, error } = await admin.storage.from("support-chat").createSignedUploadUrl(path, { upsert: false });
        if (error || !data?.token) throw error ?? new Error("Upload link তৈরি করা যায়নি।");
        return reply({ path, token: data.token });
      }
      case "chat.send": {
        requirePermission("chat.manage");
        const conversationId = clean(body.conversation_id, 80);
        const { data: conversation } = await admin.from("support_conversations").select("id,status,created_at").eq("id", conversationId).maybeSingle();
        if (!conversation) return fail("Conversation not found", 404);
        const bodyText = clean(body.message, 5000);
        const filePath = clean(body.file_path, 500);
        if (!bodyText && !filePath) return fail("মেসেজ লিখুন অথবা ফাইল যুক্ত করুন।");
        if (filePath && !filePath.startsWith(conversationId + "/")) return fail("Invalid file path", 403);
        const { data: saved, error } = await admin.from("support_messages").insert({
          conversation_id: conversationId, sender_id: authData.user.id, sender_role: "admin",
          sender_name: profile.display_name || profile.username, body: bodyText,
          file_path: filePath || null, file_name: filePath ? clean(body.file_name,180) : null,
          file_type: filePath ? clean(body.file_type,120) : null, file_size: filePath ? Math.max(0,Number(body.file_size)||0) : null
        }).select("*").single();
        if (error) throw error;
        await admin.from("support_conversations").update({ last_message_at: saved.created_at, updated_at: new Date().toISOString() }).eq("id", conversationId);
        await audit(actor, "chat.reply", "support_conversation", conversationId);
        return reply({ message: saved });
      }
      case "chat.delete": {
        requirePermission("chat.manage");
        const conversationId = clean(body.conversation_id, 80), messageId = clean(body.message_id, 80);
        const { data: message, error: messageError } = await admin.from("support_messages").select("id,file_path")
          .eq("id", messageId).eq("conversation_id", conversationId).maybeSingle();
        if (messageError) throw messageError;
        if (!message) return fail("Message not found", 404);
        if (message.file_path) {
          const { error: storageError } = await admin.storage.from("support-chat").remove([message.file_path]);
          if (storageError) throw storageError;
        }
        const { error: deleteError } = await admin.from("support_messages").delete().eq("id", messageId).eq("conversation_id", conversationId);
        if (deleteError) throw deleteError;
        const { data: latest, error: latestError } = await admin.from("support_messages").select("created_at")
          .eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (latestError) throw latestError;
        await admin.from("support_conversations").update({ last_message_at: latest?.created_at ?? conversation.created_at ?? new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", conversationId);
        await audit(actor, "chat.message.delete", "support_message", messageId, { conversation_id: conversationId, deleted_file: !!message.file_path });
        return reply({ success: true, deleted_for_everyone: true });
      }
      case "chat.close": {
        requirePermission("chat.manage");
        const conversationId = clean(body.conversation_id, 80);
        const status = body.status === "closed" ? "closed" : "open";
        const { error } = await admin.from("support_conversations").update({ status, updated_at: new Date().toISOString() }).eq("id", conversationId);
        if (error) throw error;
        return reply({ success: true });
      }
      case "me":
        return reply({ profile: { username: profile.username, display_name: profile.display_name, role: profile.role, permissions: profile.permissions } });

      case "site.content.get": {
        requirePermission("site.content");
        return reply({ content: await readSiteContent() });
      }

      case "site.upload-url": {
        requirePermission("site.content");
        const contentType = clean(body.content_type, 100).toLowerCase();
        const fileName = clean(body.file_name, 180);
        const size = Number(body.size || 0);
        const extensions: Record<string, string> = {
          "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov",
          "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
          "image/gif": "gif", "image/avif": "avif", "image/heic": "heic", "image/heif": "heif", "image/x-icon": "ico", "image/vnd.microsoft.icon": "ico"
        };
        const ext = extensions[contentType];
        if (!ext) return fail("এই file type support করা হচ্ছে না", 415);
        if (!size || size < 1 || size > 104857600) return fail("File size সর্বোচ্চ 100 MB হতে হবে", 413);
        const path = "content/" + crypto.randomUUID() + "." + ext;
        const { data, error } = await admin.storage.from("site-assets").createSignedUploadUrl(path, { upsert: false });
        if (error || !data?.token) throw error ?? new Error("Could not create upload link");
        const { data: publicData } = admin.storage.from("site-assets").getPublicUrl(path);
        await audit(actor, "site.asset.upload_authorized", "site_asset", path, { file_name: fileName, content_type: contentType, size });
        return reply({ path, token: data.token, public_url: publicData.publicUrl });
      }

      case "site.content.save": {
        requirePermission("site.content");
        const key = clean(body.key, 80);
        if (!SITE_CONTENT_KEYS.includes(key)) return fail("Unknown website content field", 400);
        let value: any = body.value;
        if (key === "site_problem_cards") {
          if (!Array.isArray(value) || value.length > 5) return fail("Problem section-এ সর্বোচ্চ ৫টি card রাখা যাবে");
          value = value.map((item: any) => ({ title: clean(item?.title, 100), subtitle: clean(item?.subtitle, 120), image: clean(item?.image, 2000) }));
        } else if (key === "site_ingredients") {
          if (!Array.isArray(value) || value.length > 30) return fail("প্রাকৃতিক উপাদানের সর্বোচ্চ ৩০টি card রাখা যাবে");
          value = value.map((item: any) => ({ title: clean(item?.title, 120), description: clean(item?.description, 1000), image: clean(item?.image, 2000) }));
        } else {
          value = clean(value, 2000);
        }
        const { error } = await admin.from("store_settings").upsert({
          setting_key: key, setting_value: { value }, updated_at: new Date().toISOString()
        }, { onConflict: "setting_key" });
        if (error) throw error;
        await audit(actor, "site.content.update", "site_content", key);
        return reply({ success: true, key, value });
      }

      case "overview": {
        if (!hasPermission(profile, "orders.view") && !hasPermission(profile, "reports.view")) throw new Error("Missing permission: orders.view or reports.view");
        const [{ count: total }, { count: newOrders }, { count: active }, { data: recent }, { count: clientsCount }] = await Promise.all([
          admin.from("orders").select("*", { count: "exact", head: true }).is("archived_at", null),
          admin.from("orders").select("*", { count: "exact", head: true }).eq("status", "new").is("archived_at", null),
          admin.from("orders").select("*", { count: "exact", head: true }).in("status", ["confirmed","processing","booked","shipped"]).is("archived_at", null),
          admin.from("orders").select("id,invoice,customer_name,phone,status,total,created_at").is("archived_at", null).order("created_at", { ascending: false }).limit(8),
          admin.from("clients").select("*", { count: "exact", head: true })
        ]);
        const { data: revenueRows } = await admin.from("orders").select("total").eq("status", "delivered").is("archived_at", null).limit(5000);
        const deliveredRevenue = (revenueRows ?? []).reduce((sum: number, row: any) => sum + Number(row.total || 0), 0);
        return reply({ metrics: { total: total ?? 0, new_orders: newOrders ?? 0, active: active ?? 0, customers: clientsCount ?? 0, delivered_revenue: deliveredRevenue }, recent: recent ?? [] });
      }

      case "orders.list": {
        requirePermission("orders.view");
        const page = Math.max(0, Math.min(1000, Number(body.page ?? 0)));
        const size = Math.max(10, Math.min(100, Number(body.page_size ?? 50)));
        let query = admin.from("orders").select("*", { count: "exact" }).is("archived_at", null)
          .order("created_at", { ascending: false }).range(page * size, page * size + size - 1);
        if (body.status && body.status !== "all") query = query.eq("status", clean(body.status, 30));
        if (body.q) {
          const q = clean(body.q, 80).replace(/[(),."'\\]/g, " ").replace(/\s+/g, " ").trim();
          if (q) query = query.or("customer_name.ilike.%"+q+"%,phone.ilike.%"+q+"%,invoice.ilike.%"+q+"%,courier_tracking_code.ilike.%"+q+"%");
        }
        const { data, count, error } = await query;
        if (error) throw error;
        return reply({ orders: data ?? [], count: count ?? 0, page, page_size: size });
      }

      case "orders.update": {
        requirePermission("orders.update");
        const id = clean(body.id, 80);
        const patch: any = { updated_at: new Date().toISOString() };
        if (body.status !== undefined) {
          if (!VALID_STATUSES.includes(body.status)) return fail("Invalid order status");
          patch.status = body.status;
        }
        if (body.payment_status !== undefined) {
          if (!VALID_PAYMENT.includes(body.payment_status)) return fail("Invalid payment status");
          patch.payment_status = body.payment_status;
        }
        if (body.internal_note !== undefined) patch.internal_note = clean(body.internal_note, 4000);
        if (body.follow_up_at !== undefined) patch.follow_up_at = body.follow_up_at || null;
        if (body.last_contacted_at !== undefined) patch.last_contacted_at = body.last_contacted_at || null;
        if (body.shipping_charge !== undefined) patch.shipping_charge = Math.max(0, Number(body.shipping_charge) || 0);
        if (body.assigned_to !== undefined) patch.assigned_to = body.assigned_to || null;
        const { data: before } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
        if (!before) return fail("Order not found", 404);
        const subtotal = Number(before.subtotal ?? (Number(before.unit_price) * Number(before.quantity)));
        if (patch.shipping_charge !== undefined) patch.total = Math.max(0, subtotal + patch.shipping_charge - Number(before.partner_discount ?? 0));
        const { data, error } = await admin.from("orders").update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        const changed = Object.keys(patch).filter(k => k !== "updated_at");
        await admin.from("order_events").insert({ order_id: id, actor_user_id: actor.user_id, event_type: "updated", description: "Order updated: " + changed.join(", "), details: { changes: patch } });
        await audit(actor, "order.update", "order", id, { changes: changed });
        return reply({ order: data });
      }

      case "orders.archive": {
        requirePermission("orders.archive");
        const id = clean(body.id, 80);
        const { error } = await admin.from("orders").update({ archived_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id);
        if (error) throw error;
        await audit(actor, "order.archive", "order", id);
        return reply({ success: true });
      }

      case "clients.list": {
        requirePermission("clients.view");
        const page = Math.max(0, Number(body.page ?? 0));
        const size = Math.max(10, Math.min(100, Number(body.page_size ?? 50)));
        let query = admin.from("clients").select("*", { count: "exact" }).order("last_order_at", { ascending: false }).range(page * size, page * size + size - 1);
        if (body.q) {
          const q = clean(body.q, 80).replace(/[(),."'\\]/g, " ").trim();
          if (q) query = query.or("full_name.ilike.%"+q+"%,phone.ilike.%"+q+"%");
        }
        const { data, count, error } = await query;
        if (error) throw error;
        return reply({ clients: data ?? [], count: count ?? 0 });
      }

      case "clients.update": {
        requirePermission("clients.manage");
        const id = clean(body.id, 80);
        const patch: any = { updated_at: new Date().toISOString() };
        if (body.notes !== undefined) patch.notes = clean(body.notes, 4000);
        if (body.email !== undefined) patch.email = clean(body.email, 200) || null;
        if (body.tags !== undefined) patch.tags = Array.isArray(body.tags) ? body.tags.map((v: any) => clean(v, 40)).filter(Boolean).slice(0, 20) : [];
        const { data, error } = await admin.from("clients").update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        await audit(actor, "client.update", "client", id);
        return reply({ client: data });
      }

      case "staff.list": {
        requirePermission("staff.manage");
        const { data, error } = await admin.from("staff_profiles").select("user_id,username,display_name,role,permissions,is_active,last_login_at,created_at").order("created_at", { ascending: false });
        if (error) throw error;
        return reply({ staff: data ?? [] });
      }

      case "staff.create": {
        requirePermission("staff.manage");
        const usernameInput = clean(body.username, 32);
        const username = usernameInput.toLowerCase();
        const email = username + ADMIN_EMAIL_SUFFIX;
        const password = String(body.password ?? "");
        const displayName = clean(body.display_name, 80);
        const permissions = [...new Set([...(Array.isArray(body.permissions) ? body.permissions.filter((p: any) => ALL_PERMISSIONS.includes(p)) : []), "chat.manage"])];

        if (!usernameValid(username)) return fail("Username 3–32 characters হতে হবে; letters, numbers, dot, underscore বা hyphen ব্যবহার করুন।", 400);
        if (!password) return fail("Subadmin password লিখুন।", 400);
        if (profile.role !== "admin" && permissions.some((p: string) => !hasPermission(profile, p))) {
          return fail("আপনার অনুমতি নেই এমন permission দিতে পারবেন না।", 403);
        }

        const { data: staffRows, error: profileLookupError } = await admin
          .from("staff_profiles").select("user_id,username");
        if (profileLookupError) throw profileLookupError;
        const existingProfile = (staffRows ?? []).find((row: any) =>
          String(row.username ?? "").toLowerCase() === username
        );
        if (existingProfile) {
          return fail("এই username আগে থেকেই আছে। Staff তালিকা থেকে account manage করুন অথবা অন্য username দিন।", 409);
        }

        let authUser: any = null;
        let createdNewAuthUser = false;
        const { data: authList, error: authListError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (authListError) throw authListError;
        authUser = (authList.users ?? []).find((u: any) => String(u.email ?? "").toLowerCase() === email) ?? null;

        if (authUser) {
          const { data: linkedProfile, error: linkedProfileError } = await admin
            .from("staff_profiles").select("user_id").eq("user_id", authUser.id).maybeSingle();
          if (linkedProfileError) throw linkedProfileError;
          if (linkedProfile) {
            return fail("এই username-এর staff account আগে থেকেই আছে। Staff তালিকা থেকে password reset বা permissions পরিবর্তন করুন।", 409);
          }

          // Recover an earlier Auth-only staff account left without its staff profile.
          const { data: repaired, error: repairError } = await admin.auth.admin.updateUserById(authUser.id, {
            password,
            email_confirm: true,
            user_metadata: { ...(authUser.user_metadata ?? {}), username, display_name: displayName }
          });
          if (repairError || !repaired.user) throw repairError ?? new Error("আগের অসম্পূর্ণ account recover করা যায়নি।");
          authUser = repaired.user;
        } else {
          const { data: created, error: createError } = await admin.auth.admin.createUser({
            email, password, email_confirm: true,
            user_metadata: { username, display_name: displayName }
          });
          if (createError || !created.user) {
            const message = createError?.message ?? "Subadmin account তৈরি করা যায়নি।";
            if (/already.*registered|already.*exists|duplicate/i.test(message)) {
              return fail("এই username আগে থেকেই নিবন্ধিত। অন্য username ব্যবহার করুন অথবা Staff তালিকায় account খুঁজুন।", 409);
            }
            return fail(message, 400);
          }
          authUser = created.user;
          createdNewAuthUser = true;
        }

        const { error: insertError } = await admin.from("staff_profiles").insert({
          user_id: authUser.id, username, display_name: displayName,
          role: "subadmin", permissions, is_active: true, created_by: actor.user_id
        });
        if (insertError) {
          if (createdNewAuthUser) await admin.auth.admin.deleteUser(authUser.id);
          if (insertError.code === "23505") return fail("এই username ইতিমধ্যে ব্যবহার হচ্ছে। অন্য username দিন।", 409);
          throw insertError;
        }
        await audit(actor, "staff.create", "staff", authUser.id, { username, permissions, recovered_auth_user: !createdNewAuthUser });
        return reply({ success: true, username, recovered: !createdNewAuthUser });
      }

      case "staff.permissions": {
        requirePermission("staff.manage");
        const userId = clean(body.user_id, 80);
        const permissions = [...new Set([...(Array.isArray(body.permissions) ? body.permissions.filter((p: any) => ALL_PERMISSIONS.includes(p)) : []), "chat.manage"])];
        if (profile.role !== "admin" && permissions.some((p: string) => !hasPermission(profile, p))) return fail("You cannot grant permissions you do not have");
        const { data: target } = await admin.from("staff_profiles").select("role").eq("user_id", userId).maybeSingle();
        if (!target || target.role === "admin") return fail("Admin account cannot be changed here", 403);
        const { error } = await admin.from("staff_profiles").update({ permissions, updated_at: new Date().toISOString() }).eq("user_id", userId);
        if (error) throw error;
        await audit(actor, "staff.permissions", "staff", userId, { permissions });
        return reply({ success: true });
      }

      case "staff.active": {
        requirePermission("staff.manage");
        const userId = clean(body.user_id, 80);
        const { data: target } = await admin.from("staff_profiles").select("role").eq("user_id", userId).maybeSingle();
        if (!target || target.role === "admin") return fail("Admin account cannot be changed here", 403);
        const active = Boolean(body.is_active);
        const { error } = await admin.from("staff_profiles").update({ is_active: active, updated_at: new Date().toISOString() }).eq("user_id", userId);
        if (error) throw error;
        if (!active) await admin.auth.admin.signOut(userId, "global");
        await audit(actor, "staff.active", "staff", userId, { is_active: active });
        return reply({ success: true });
      }

      case "staff.password": {
        requirePermission("staff.manage");
        const userId = clean(body.user_id, 80);
        const password = String(body.password ?? "");
        if (!password) return fail("Password is required");
        const { data: target } = await admin.from("staff_profiles").select("role").eq("user_id", userId).maybeSingle();
        if (!target || target.role === "admin") return fail("Admin password cannot be reset here", 403);
        const { error } = await admin.auth.admin.updateUserById(userId, { password });
        if (error) throw error;
        await audit(actor, "staff.password", "staff", userId);
        return reply({ success: true });
      }

      case "courier.save": {
        requirePermission("courier.settings");
        const { error } = await admin.rpc("set_steadfast_credentials", { p_api_key: clean(body.api_key, 500), p_secret_key: clean(body.secret_key, 500) });
        if (error) throw error;
        await audit(actor, "courier.credentials.save", "integration", "steadfast");
        return reply({ success: true, message: "Steadfast credentials encrypted in Supabase Vault." });
      }

      case "courier.balance": {
        requirePermission("courier.settings");
        const credentials = await getCourierCredentials();
        const data = await steadfastFetch("/get_balance", credentials);
        return reply({ balance: data });
      }

      case "courier.book": {
        requirePermission("courier.book");
        const id = clean(body.order_id, 80);
        const { data: order, error: orderError } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
        if (orderError) throw orderError;
        if (!order) return fail("Order not found", 404);
        if (order.courier_consignment_id || order.courier_tracking_code) return fail("This order has already been booked with a courier", 409);
        if (!order.invoice) return fail("Order invoice is missing", 400);
        const courierPhone = phone11(order.phone);
        const courierName = clean(order.customer_name, 100);
        const courierAddress = clean([order.address, order.area, order.thana, order.district].filter(Boolean).join(", "), 250);
        const codAmount = order.payment_status === "paid" ? 0 : Number(order.total ?? order.subtotal ?? 0);
        const totalLot = Number(order.quantity || 1);
        if (!/^01[3-9]\d{8}$/.test(courierPhone)) return fail("Customer phone must be a valid Bangladesh 11-digit mobile number", 400);
        if (!/^[A-Za-z0-9_-]{1,100}$/.test(String(order.invoice))) return fail("Order invoice format is not accepted by Steadfast", 400);
        if (courierName.length < 2) return fail("Customer name is required for courier booking", 400);
        if (courierAddress.length < 8) return fail("Full delivery address (house/road, area, thana and district) is required for courier booking", 400);
        if (!Number.isFinite(codAmount) || codAmount < 0) return fail("COD amount is invalid", 400);
        if (!Number.isInteger(totalLot) || totalLot < 1) return fail("Parcel quantity is invalid", 400);
        const credentials = await getCourierCredentials();
        const payload = {
          invoice: order.invoice,
          recipient_name: courierName,
          recipient_phone: courierPhone,
          recipient_address: courierAddress,
          cod_amount: codAmount,
          delivery_type: 0,
          item_description: clean(String(totalLot) + " x " + String(order.product_name), 200),
          total_lot: totalLot,
          note: clean(order.internal_note, 250)
        };
        const response = await steadfastFetch("/create_order", credentials, "POST", payload);
        const result = response?.data ?? response;
        const consignmentId = result?.consignment_id ?? result?.consignmentId ?? null;
        const trackingCode = result?.tracking_code ?? result?.trackingCode ?? null;
        if (!consignmentId && !trackingCode && response?.status !== 200) return fail(response?.message ?? "Steadfast did not confirm the booking", 502);
        const { data: updated, error: updateError } = await admin.from("orders").update({
          courier_provider: "steadfast", courier_consignment_id: consignmentId ? String(consignmentId) : null,
          courier_tracking_code: trackingCode ? String(trackingCode) : null, courier_status: result?.status ?? "in_review",
          courier_booked_at: new Date().toISOString(), courier_response: response, status: "booked",
          updated_at: new Date().toISOString()
        }).eq("id", id).select("*").single();
        if (updateError) throw updateError;
        await admin.from("order_events").insert({ order_id: id, actor_user_id: actor.user_id, event_type: "courier_booked", description: "Booked with Steadfast Courier", details: { consignment_id: consignmentId, tracking_code: trackingCode } });
        await audit(actor, "courier.book", "order", id, { consignment_id: consignmentId, tracking_code: trackingCode });
        return reply({ success: true, order: updated, courier: result });
      }

      case "courier.track": {
        requirePermission("orders.view");
        const id = clean(body.order_id, 80);
        const { data: order } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
        if (!order || !order.invoice) return fail("Order not found or invoice missing", 404);
        if (order.courier_provider !== "steadfast") return fail("No Steadfast booking found for this order", 400);
        const credentials = await getCourierCredentials();
        const response = await steadfastFetch("/status_by_invoice/" + encodeURIComponent(order.invoice), credentials);
        const result = response?.delivery_status ? response : (response?.data ?? response);
        const deliveryStatus = clean(result?.delivery_status, 100).toLowerCase();
        const mappedOrderStatus = TRACKING_STATUS_TO_ORDER[deliveryStatus];
        const patch: any = {
          courier_status: deliveryStatus || order.courier_status,
          courier_response: response,
          updated_at: new Date().toISOString()
        };
        if (mappedOrderStatus) patch.status = mappedOrderStatus;
        const { data: updatedOrder, error } = await admin.from("orders").update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        const statusUpdated = Boolean(mappedOrderStatus && mappedOrderStatus !== order.status);
        await admin.from("order_events").insert({
          order_id: id,
          actor_user_id: actor.user_id,
          event_type: mappedOrderStatus ? "courier_status" : "courier_tracking",
          description: mappedOrderStatus
            ? "Steadfast delivery status synced: " + deliveryStatus
            : "Courier tracking refreshed",
          details: { delivery_status: deliveryStatus || null, mapped_order_status: mappedOrderStatus ?? null }
        });
        if (mappedOrderStatus) {
          await audit(actor, "courier.status.sync", "order", id, {
            delivery_status: deliveryStatus, order_status: mappedOrderStatus, status_changed: statusUpdated
          });
        }
        return reply({ tracking: result, order: updatedOrder, status_updated: statusUpdated });
      }

      case "product.verify.admin.list": {
        requirePermission("products.manage");
        const { data, error } = await admin.from("verified_products")
          .select("id,display_phone,phone_normalized,verification_token,label,is_active,created_at,revoked_at")
          .order("created_at", { ascending: false });
        if (error) throw error;
        return reply({ items: data ?? [] });
      }

      case "product.verify.admin.add": {
        requirePermission("products.manage");
        const values = Array.isArray(body.phones) ? body.phones : [body.phone];
        if (!values.length || values.length > 100) return fail("একবারে ১ থেকে ১০০টি নম্বর যোগ করতে পারবেন।", 400);
        const unique = new Map<string, string>();
        const invalid: string[] = [];
        for (const value of values) {
          const display = clean(value, 60);
          if (!display) continue;
          const normalized = normalizeVerifiedProductPhone(display);
          if (!normalized) { invalid.push(display); continue; }
          if (!unique.has(normalized)) unique.set(normalized, display);
        }
        if (!unique.size && invalid.length) return fail("কোনো সঠিক বাংলাদেশি মোবাইল নম্বর পাওয়া যায়নি।", 400);
        const numbers = Array.from(unique.keys());
        const { data: existingRows, error: lookupError } = await admin.from("verified_products")
          .select("id,phone_normalized,is_active").in("phone_normalized", numbers);
        if (lookupError) throw lookupError;
        const existing = new Map((existingRows ?? []).map((row: any) => [row.phone_normalized, row]));
        const added: any[] = [];
        const skipped: string[] = [];
        for (const [normalized, display] of unique.entries()) {
          const old: any = existing.get(normalized);
          if (old?.is_active) { skipped.push(display); continue; }
          const token = crypto.randomUUID();
          if (old) {
            const { data, error } = await admin.from("verified_products").update({
              display_phone: display, verification_token: token, label: clean(body.label, 120) || "Ayusokti verified product",
              is_active: true, created_by: actor.user_id, created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(), revoked_at: null
            }).eq("id", old.id)
              .select("id,display_phone,verification_token,is_active,created_at").single();
            if (error) throw error;
            added.push(data);
          } else {
            const { data, error } = await admin.from("verified_products").insert({
              phone_normalized: normalized, display_phone: display, verification_token: token,
              label: clean(body.label, 120) || "Ayusokti verified product",
              is_active: true, created_by: actor.user_id
            }).select("id,display_phone,verification_token,is_active,created_at").single();
            if (error) throw error;
            added.push(data);
          }
        }
        await audit(actor, "product.verify.add", "verified_product", added.map((x: any) => x.id).join(","), {
          added: added.length, skipped: skipped.length, invalid: invalid.length
        });
        return reply({
          success: true, added: added.map((row: any) => ({
            ...row, verification_link: "https://www.ayusokti.com/api/verify-link?token=" + encodeURIComponent(row.verification_token)
          })),
          skipped, invalid, message: added.length + "টি নম্বর অনুমোদন করা হয়েছে।"
        });
      }

      case "product.verify.admin.status": {
        requirePermission("products.manage");
        const id = clean(body.id, 80);
        const active = Boolean(body.is_active);
        const { data: current, error: currentError } = await admin.from("verified_products")
          .select("id,phone_normalized,verification_token").eq("id", id).maybeSingle();
        if (currentError) throw currentError;
        if (!current) return fail("অনুমোদিত নম্বরটি পাওয়া যায়নি।", 404);
        const patch: any = {
          is_active: active, updated_at: new Date().toISOString(),
          revoked_at: active ? null : new Date().toISOString()
        };
        if (active) patch.verification_token = crypto.randomUUID();
        const { data, error } = await admin.from("verified_products").update(patch)
          .eq("id", id).select("id,display_phone,verification_token,is_active,created_at,revoked_at").single();
        if (error) throw error;
        await audit(actor, active ? "product.verify.reactivate" : "product.verify.revoke", "verified_product", id, { is_active: active });
        return reply({
          success: true, item: data,
          verification_link: active ? "https://www.ayusokti.com/api/verify-link?token=" + encodeURIComponent(data.verification_token) : null
        });
      }

      case "products.list": {
        requirePermission("products.manage");
        const { data, error } = await admin.from("products").select("*").order("created_at", { ascending: false });
        if (error) throw error;
        return reply({ products: data ?? [] });
      }

      case "products.update": {
        requirePermission("products.manage");
        const id = clean(body.id, 80);
        const patch: any = { updated_at: new Date().toISOString() };
        if (body.price !== undefined) patch.price = Math.max(0, Number(body.price) || 0);
        if (body.stock !== undefined) patch.stock = Math.max(0, Math.floor(Number(body.stock) || 0));
        if (body.description !== undefined) patch.description = clean(body.description, 1000);
        if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);
        const { data, error } = await admin.from("products").update(patch).eq("id", id).select("*").single();
        if (error) throw error;
        await audit(actor, "product.update", "product", id, patch);
        return reply({ product: data });
      }

      case "audit.list": {
        requirePermission("audit.view");
        const { data, error } = await admin.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(100);
        if (error) throw error;
        return reply({ logs: data ?? [] });
      }

      default:
        return fail("Unknown action", 404);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error";
    return fail(message.slice(0, 500), 400);
  }
});