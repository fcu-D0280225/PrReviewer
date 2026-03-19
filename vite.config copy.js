from openai import OpenAI

client = OpenAI(
    base_url="http://10.10.2.28:8001/v1",
    api_key="not-needed"
)

# 單筆
response = client.embeddings.create(
    model="BAAI/bge-large-zh-v1.5",
    input="測試中文嵌入向量"
)
vector = response.data[0].embedding
print(f"維度: {len(vector)}")  # 1024

# 批次 
response = client.embeddings.create(
    model="BAAI/bge-large-zh-v1.5",
    input=["你好世界", "資料庫錯誤分析", "Hello World"]
)
for item in response.data:
    print(f"[{item.index}] dim={len(item.embedding)}")