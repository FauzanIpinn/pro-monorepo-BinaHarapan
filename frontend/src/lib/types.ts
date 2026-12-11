export type UserRole = "parent" | "admin" | "treasurer";

export type PaymentStatus = "pending" | "verified" | "rejected";

export type PaymentMethod = "bank_transfer" | "e_wallet" | "cash";

export interface UserBrief {
  id: number;
  name: string;
  email: string;
}

export interface StudentProfile {
  id: number;
  parent_id: number;
  full_name: string;
  nis: string;
  class_name: string;
  academic_year: string;
  monthly_fee: number;
  is_active: boolean;
  parent?: UserBrief | null;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  role_label: string;
  children?: StudentProfile[];
}

export interface PaymentProof {
  original_name: string;
  mime_type: string;
  download_url: string;
}

export interface PaymentItem {
  id: number;
  student_id: number;
  billing_period: string;
  amount: number;
  payment_method: PaymentMethod | string;
  reference_number: string | null;
  status: PaymentStatus;
  status_label: string;
  student_notes: string | null;
  rejection_reason: string | null;
  proof: PaymentProof;
  student?: StudentProfile;
  submitted_by?: UserBrief | null;
  verified_by?: UserBrief | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaginationMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface PeriodStatusResponse {
  student: StudentProfile;
  billing_period: string;
  monthly_fee: number;
  can_pay: boolean;
  active_payment: PaymentItem | null;
  latest_rejected_payment: PaymentItem | null;
}

export interface TreasurerSummary {
  billing_period: string;
  class_name: string | null;
  total_students: number;
  verified_count: number;
  pending_count: number;
  rejected_count: number;
  unpaid_count: number;
  total_verified_amount: number;
  total_pending_amount: number;
  expected_total_amount: number;
  collection_rate_percent: number;
}

export interface UnpaidStudentItem extends StudentProfile {
  latest_rejected_payment: {
    id: number;
    rejection_reason: string | null;
    verified_at: string | null;
  } | null;
}

export interface UnpaidStudentsResponse extends PaginatedResponse<UnpaidStudentItem> {
  billing_period: string;
}

export interface ApiErrorPayload {
  message?: string;
  errors?: Record<string, string[]>;
}
