from pydantic import BaseModel, ConfigDict, Field

class Product(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    unit: str
    unit_price: float = Field(ge=0)
    stock: float = Field(ge=0)
    active: bool = True
