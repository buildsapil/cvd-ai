from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from server.routers import model_router
import os

app = FastAPI(
    title="CVD-AI risk API",
    description="10-year coronary heart disease risk from one logistic regression (no class balancing), "
                "plus the Framingham Risk Score for comparison. A student research project, not medical advice.",
    version="2.0.0"
)

# Get allowed origins from environment variable or use defaults
allowed_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
).split(",")

# Add CORS middleware to allow frontend to connect
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# The one risk endpoint
app.include_router(model_router.router)


@app.get("/")
def root():
    return {"message": "CVD-AI risk API. POST /risk, docs at /docs."}


@app.get("/health")
def health_check():
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
