import type {
  User,
  UserCreateInput,
  UserLoginInput,
  CVDReport,
  CVDReportCreateInput,
  ApiResponse,
} from "../types/auth";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(
  /\/$/,
  ""
);

export class ApiError extends Error {
  public status: number;
  public data: any;

  constructor(message: string, status: number, data: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

type AuthResponse = ApiResponse<{ user: User }> & { token?: string };

// Get stored token
export const getToken = (): string | null => {
  return localStorage.getItem("token");
};

// Store token
export const setToken = (token: string): void => {
  localStorage.setItem("token", token);
};

// Remove token
export const removeToken = (): void => {
  localStorage.removeItem("token");
};

// Base fetch wrapper with error handling
const apiRequest = async <T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> => {
  const url = `${API_BASE_URL}/api${endpoint}`;
  const token = getToken();

  const config: RequestInit = {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  };

  if (token) {
    config.headers = {
      ...config.headers,
      Authorization: `Bearer ${token}`,
    };
  }

  try {
    const response = await fetch(url, config);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new ApiError(
        errorData.message || `HTTP ${response.status}: ${response.statusText}`,
        response.status,
        errorData
      );
    }

    const data = await response.json();
    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      error instanceof Error ? error.message : "An unexpected error occurred",
      0,
      null
    );
  }
};

// Auth API calls
export const authApi = {
  // Register new user
  register: async (
    userData: UserCreateInput
  ): Promise<AuthResponse> => {
    const response = await apiRequest<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(userData),
    });

    const token = response.token;
    if (token) {
      setToken(token);
    }
    if (response.data?.user) {
      localStorage.setItem("user", JSON.stringify(response.data.user));
    }

    return response;
  },

  // Login user
  login: async (
    credentials: UserLoginInput
  ): Promise<AuthResponse> => {
    const response = await apiRequest<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(credentials),
    });
    const token = response.token;
    if (token) {
      setToken(token);
    }
    if (response.data?.user) {
      localStorage.setItem("user", JSON.stringify(response.data.user));
    }

    return response;
  },

  // Logout user
  logout: async (): Promise<void> => {
    try {
      await apiRequest("/auth/logout", {
        method: "POST",
      });
    } finally {
      removeToken();
      localStorage.removeItem("user");
    }
  },

  // Get current user profile
  getProfile: async (): Promise<ApiResponse<{ user: User }>> => {
    return apiRequest<ApiResponse<{ user: User }>>("/auth/me");
  },
};

// CVD Reports API
export const cvdReportsApi = {
  // Get user's CVD report history
  getHistory: async (): Promise<ApiResponse<{ reports: CVDReport[] }>> => {
    return apiRequest<ApiResponse<{ reports: CVDReport[] }>>(
      `/reports/history`
    );
  },

  // Create new CVD report
  createReport: async (
    reportData: CVDReportCreateInput
  ): Promise<ApiResponse<CVDReport>> => {
    return apiRequest<ApiResponse<CVDReport>>("/reports", {
      method: "POST",
      body: JSON.stringify(reportData),
    });
  },

  // Delete CVD report
  deleteReport: async (reportId: string): Promise<ApiResponse<void>> => {
    return apiRequest<ApiResponse<void>>(`/reports/${reportId}`, {
      method: "DELETE",
    });
  },
};

// ---------------------------------------------------------------------------
// Python model server: the risk calculator. Needs no account.
// ---------------------------------------------------------------------------

// Raw measurements. Nothing is scaled here: the saved pipeline on the server
// does that. null means "left blank", and the pipeline fills it in.
export interface RiskInput {
  male: 0 | 1;
  age: number;
  currentSmoker: 0 | 1;
  BPMeds: 0 | 1;
  diabetes: 0 | 1;
  sysBP: number;
  BMI: number;
  education: number | null;
  cigsPerDay: number | null;
  prevalentStroke: 0 | 1 | null;
  prevalentHyp: 0 | 1 | null;
  totChol: number | null;
  diaBP: number | null;
  heartRate: number | null;
  glucose: number | null;
}

export interface RiskOutput {
  model: string;
  model_risk: number; // 0 to 1, coronary heart disease within 10 years
  framingham_risk: number; // 0 to 1, any cardiovascular disease within 10 years
  dataset_rate: number; // 0 to 1, share of cases in the data
  filled_in: Record<string, number>; // blank inputs and the value used instead
  outside_training_range: string[];
}

const ML_API_BASE_URL = (
  import.meta.env.VITE_ML_API_URL || "http://localhost:8001"
).replace(/\/$/, "");

export const riskApi = {
  estimate: async (input: RiskInput): Promise<RiskOutput> => {
    let response: Response;
    try {
      response = await fetch(`${ML_API_BASE_URL}/risk`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
    } catch {
      throw new ApiError("Could not reach the model server.", 0, null);
    }

    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      // FastAPI reports a rejected input as { detail: [{ loc, msg }, ...] }
      const detail = Array.isArray(payload?.detail)
        ? payload.detail
            .map((d: { loc?: string[]; msg?: string }) => `${d.loc?.slice(-1)[0]}: ${d.msg}`)
            .join("; ")
        : null;
      throw new ApiError(
        detail || `The model server answered with an error (${response.status}).`,
        response.status,
        payload
      );
    }
    return response.json();
  },
};
