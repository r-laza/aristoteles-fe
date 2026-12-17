import { api, apiDelete } from "../../services/api";
export type AcademicCycle = {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  feeId: number | null;
  fee: EnrollmentFee | null;
  category: CycleCategory;
  cycleType: AcademicCycleType;
  paymentType: CyclePaymentType;
  pensionDueRule: PreuniversityDueRule | null;
  preuniversityFee: string | null;
  preuniversityInstallments: number | null;
  preuniversityDueRule: PreuniversityDueRule | null;
  students: number;
  groups: number;
  branches: { branch: Branch }[];
  status: "UPCOMING" | "ACTIVE" | "CLOSED";
};
export type CycleCategory = "SCHOOL" | "PREUNIVERSITY";
export type AcademicCycleType = "ANNUAL" | "SUMMER";
export type CyclePaymentType = "MONTHLY" | "INSTALLMENTS";
export type PreuniversityDueRule = "FIFTEENTH" | "LAST_DAY";
export type CycleStatus = "active" | "upcoming" | "closed";

// Date-only values are compared without UTC conversion, including both endpoints.
export function todayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function cycleStatus(cycle: AcademicCycle, today: string): CycleStatus {
  void today;
  return cycle.status.toLowerCase() as CycleStatus;
}
export function orderCycles(
  cycles: AcademicCycle[],
  today: string,
): AcademicCycle[] {
  const rank = { active: 0, upcoming: 1, closed: 2 };
  return [...cycles].sort((a, b) => {
    const statusA = cycleStatus(a, today);
    const statusB = cycleStatus(b, today);
    return (
      rank[statusA] - rank[statusB] ||
      (statusA === "upcoming"
        ? a.startDate.localeCompare(b.startDate)
        : b.endDate.localeCompare(a.endDate)) ||
      a.name.localeCompare(b.name)
    );
  });
}
type CycleResponse = {
  feeId: number | null;
  fee: EnrollmentFee | null;
  category: CycleCategory;
  cycleType: AcademicCycleType;
  paymentType: CyclePaymentType;
  pensionDueRule: PreuniversityDueRule | null;
  preuniversityFee: string | null;
  preuniversityInstallments: number | null;
  preuniversityDueRule: PreuniversityDueRule | null;
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  _count: { enrollments: number; groups: number };
  branches: { branch: Branch }[];
  status: "UPCOMING" | "ACTIVE" | "CLOSED";
};
function mapCycle(cycle: CycleResponse): AcademicCycle {
  return {
    id: cycle.id,
    name: cycle.name,
    startDate: cycle.startDate.slice(0, 10),
    endDate: cycle.endDate.slice(0, 10),
    feeId: cycle.feeId,
    fee: cycle.fee,
    category: cycle.category,
    cycleType: cycle.cycleType,
    paymentType: cycle.paymentType,
    pensionDueRule: cycle.pensionDueRule,
    preuniversityFee: cycle.preuniversityFee,
    preuniversityInstallments: cycle.preuniversityInstallments,
    preuniversityDueRule: cycle.preuniversityDueRule,
    students: cycle._count.enrollments,
    groups: cycle._count.groups,
    branches: cycle.branches,
    status: cycle.status,
  };
}
export async function readCycles(): Promise<AcademicCycle[]> {
  return (await api<CycleResponse[]>("/api/admin/cycles")).map(mapCycle);
}
export async function getCycle(id: string): Promise<AcademicCycle> {
  return mapCycle(await api<CycleResponse>(`/api/admin/cycles/${id}`));
}
export type GroupAssignment = {
  branchId: number;
  groupId: number;
  pensionId: number | null;
};
export async function saveCycle(
  cycle: {
    category: CycleCategory;
    cycleType: AcademicCycleType;
    paymentType: CyclePaymentType;
    pensionDueRule: PreuniversityDueRule;
    feeId: number | null;
    groups: GroupAssignment[];
    branchIds: number[];
    name: string;
    startDate: string;
    endDate: string;
  },
  id?: number,
): Promise<AcademicCycle> {
  return mapCycle(
    await api<CycleResponse>(
      id ? `/api/admin/cycles/${id}` : "/api/admin/cycles",
      {
        groups: cycle.groups,
        branchIds: cycle.branchIds,
        category: cycle.category,
        cycleType: cycle.cycleType,
        paymentType: cycle.paymentType,
        pensionDueRule: cycle.pensionDueRule,
        feeId: cycle.feeId,
        name: cycle.name,
        startDate: cycle.startDate,
        endDate: cycle.endDate,
      },
    ),
  );
}
export type CatalogGroup = ReusableGroup & { _count: { cycles: number } };
export type Branch = {
  id: number;
  name: string;
  address: string | null;
  details: string | null;
  isActive: boolean;
  _count?: { groups: number; cycles: number };
};
export type ReusableGroup = { id: number; name: string };
export type CatalogFee = EnrollmentFee & {
  _count: { cycles: number; cycleGroups: number; enrollments: number };
};
export type EnrollmentFee = {
  id: number;
  name: string;
  amount: string;
  validFrom: string;
  validUntil: string | null;
};
export function feeAvailable(
  fee: EnrollmentFee,
  today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()),
) {
  return (
    fee.validFrom.slice(0, 10) <= today &&
    (!fee.validUntil || fee.validUntil.slice(0, 10) >= today)
  );
}
export type Pension = {
  id: number;
  name: string;
  amount: string;
  dueDay: number;
  isActive: boolean;
};
export type CatalogPension = Pension & { _count: { cycleGroups: number } };
export type CycleGroup = {
  pension: Pension | null;
  pensionId: number | null;
  reusableGroupId: number;
  fees: EnrollmentFee[];
  id: number;
  name: string;
  _count: { enrollments: number };
  reusableGroup: ReusableGroup;
  branch: Branch;
};
export type CycleEnrollment = {
  id: number;
  createdAt: string;
  student: { id: number; fullName: string; dni: string };
  group: { id: number; name: string };
  branch: Branch;
  transfers: EnrollmentTransfer[];
  fee: EnrollmentFee;
  baseAmount: string;
  discountPercent: string | null;
  discountAmount: string;
  discountReason: string | null;
  finalAmount: string;
  pensionAmount: string | null;
  status: "ACTIVE";
};
export type EnrollmentTransfer = {
  id: number;
  transferDate: string;
  reason: string | null;
  previousBranch: Branch;
  newBranch: Branch;
  previousGroup: { reusableGroup: ReusableGroup };
  newGroup: { reusableGroup: ReusableGroup };
};
export type AvailableStudent = {
  id: number;
  fullName: string;
  dni: string;
  representativeName: string;
  representativeDocumentType: "DNI" | "CE" | "PASSPORT" | null;
  representativeDocumentNumber: string | null;
  relationship: "FATHER" | "MOTHER" | "OTHER";
  relationshipOther: string | null;
  primaryPhone: string;
};
export const cycleApi = {
  branches: () => api<Branch[]>("/api/admin/branches"),
  saveBranch: (
    input: Pick<Branch, "name" | "address" | "details" | "isActive">,
    id?: number,
  ) =>
    api<Branch>(
      id ? `/api/admin/branches/${id}` : "/api/admin/branches",
      input,
    ),
  deleteBranch: (id: number) =>
    apiDelete<{ id: number }>(`/api/admin/branches/${id}`),
  updateDetails: (
    id: number,
    input: {
      feeId: number | null;
      name: string;
      startDate: string;
      endDate: string;
    },
  ) =>
    api<CycleResponse>(`/api/admin/cycles/${id}/details`, input).then(mapCycle),
  reusablePensions: () => api<CatalogPension[]>("/api/admin/pensions"),
  savePension: (input: Omit<Pension, "id">, id?: number) =>
    api<Pension>(
      id ? `/api/admin/pensions/${id}` : "/api/admin/pensions",
      input,
    ),
  deletePension: (id: number) =>
    apiDelete<{ id: number }>(`/api/admin/pensions/${id}`),
  deleteCycle: (id: number) =>
    apiDelete<{ id: number }>(`/api/admin/cycles/${id}`),
  activateCycle: (id: number) =>
    api<CycleResponse>(`/api/admin/cycles/${id}/activate`, {}).then(mapCycle),
  closeCycle: (id: number) =>
    api<CycleResponse>(`/api/admin/cycles/${id}/close`, {}).then(mapCycle),
  groups: (id: string) => api<CycleGroup[]>(`/api/admin/cycles/${id}/groups`),
  groupsForBranch: (id: string, branchId: string) =>
    api<CycleGroup[]>(`/api/admin/cycles/${id}/branches/${branchId}/groups`),
  availableGroups: (id: string, branchId: number) =>
    api<CatalogGroup[]>(
      `/api/admin/cycles/${id}/branches/${branchId}/available-groups`,
    ),
  addCycleBranch: (id: string, branchId: number) =>
    api<{ branch: Branch }>(`/api/admin/cycles/${id}/branches`, { branchId }),
  configureCycleBranch: (
    id: string,
    branchId: number,
    groups: { groupId: number; pensionId: number }[],
  ) =>
    api<{ branchId: number }>(`/api/admin/cycles/${id}/branches/configure`, {
      branchId,
      groups,
    }),
  deleteCycleBranch: (id: string, branchId: number) =>
    apiDelete<{ branchId: number }>(`/api/admin/cycles/${id}/branches/${branchId}`),
  addCycleGroup: (
    id: string,
    branchId: number,
    groupId: number,
    pensionId: number,
  ) =>
    api<CycleGroup>(`/api/admin/cycles/${id}/groups`, {
      branchId,
      groupId,
      pensionId,
    }),
  deleteCycleGroup: (cycleId: string, groupId: number) =>
    apiDelete<{ id: number }>(`/api/admin/cycles/${cycleId}/groups/${groupId}`),
  deleteGroup: (id: number) =>
    apiDelete<{ id: number }>(`/api/admin/groups/${id}`),
  reusableGroups: () => api<CatalogGroup[]>("/api/admin/groups"),
  saveGroup: (name: string, id?: number) =>
    api<ReusableGroup>(id ? `/api/admin/groups/${id}` : "/api/admin/groups", {
      name,
    }),
  deleteFee: (id: number) =>
    apiDelete<{ id: number }>(`/api/admin/fees/${id}`),
  reusableFees: () => api<CatalogFee[]>("/api/admin/fees"),
  saveFee: (
    input: {
      name: string;
      amount: string;
      validFrom: string;
      validUntil: string;
    },
    id?: number,
  ) =>
    api<EnrollmentFee>(id ? `/api/admin/fees/${id}` : "/api/admin/fees", input),
  available: (id: string) =>
    api<AvailableStudent[]>(`/api/admin/cycles/${id}/available-students`),
  enrollments: (id: string) =>
    api<CycleEnrollment[]>(`/api/admin/cycles/${id}/enrollments`),
  enroll: (
    id: string,
    input: {
      studentId: number;
      branchId: number;
      groupId: number;
      pensionDiscountAmount: string;
      discountReason: string;
      preuniversityInstallments?: number;
      preuniversityDueRule?: PreuniversityDueRule;
    },
  ) => api<CycleEnrollment>(`/api/admin/cycles/${id}/enrollments`, input),
  transfer: (
    enrollmentId: number,
    input: {
      branchId: number;
      groupId: number;
      transferDate: string;
      reason: string;
    },
  ) =>
    api<CycleEnrollment>(
      `/api/admin/cycles/enrollments/${enrollmentId}/transfer`,
      input,
    ),
};
export function formatCycleDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
