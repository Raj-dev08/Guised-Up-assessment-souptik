# Technical Solution Document (TSD)

## Real Connections Feed

**Project:** Guised Up Take Home Assignment

**Role:** Full Stack Developer

---

# Overview

The goal of this feature is to build a personalized social feed that prioritizes authenticity instead of popularity.

Unlike traditional social platforms that rank content using likes or follower counts, this feed focuses on four primary signals:

* Semantic similarity
* Relationship depth
* Authenticity
* Time decay

The recommendation system combines these signals into a single ranking score and returns the highest scoring posts for each authenticated user.

---

# System Architecture

```
                React Native App
                       |
             Laravel Sanctum Auth
                       |
         ----------------------------
         |            |             |
      Posts API    Feed API     Search API
         |            |             |
         |            |             |
      MySQL      Pinecone Vector DB |
         |            |             |
         ------------Laravel---------
                      |
             OpenAI Embeddings API
```

### Components

**React Native**

Responsible for

* Login
* Feed
* Infinite scrolling
* Search
* User interactions

---

**Laravel**

Acts as the primary backend.

Responsible for

* Authentication
* Feed ranking
* Business logic
* Interaction logging
* Post creation
* Calling Pinecone through HTTP

---

**MySQL**

Stores relational data.

* Users
* Posts
* Interactions
* Authentication tokens

---

**Pinecone**

Stores vector embeddings of every post.

Used for

* Semantic search
* Personalized recommendations

---

**OpenAI Embeddings**

Generates embeddings whenever a post is created.

Those embeddings are immediately stored inside Pinecone.

---

# Database Design

## users

| Column     | Type      |
| ---------- | --------- |
| id         | bigint    |
| name       | string    |
| email      | string    |
| password   | string    |
| interests  | text      |
| created_at | timestamp |

The interests column stores a natural language representation of the user's interests.

Example

```
Football
AI
React
Laravel
Travel
```

This is continuously updated whenever the user interacts with content.

---

## posts

| Column             | Type      |
| ------------------ | --------- |
| id                 | bigint    |
| user_id            | bigint    |
| text               | text      |
| image_url          | string    |
| authenticity_score | float     |
| created_at         | timestamp |

Relationships

```
User
  |
  | hasMany
  |
Posts
```

---

## interactions

| Column     | Type      |
| ---------- | --------- |
| id         | bigint    |
| user_id    | bigint    |
| post_id    | bigint    |
| type       | enum      |
| weight     | integer   |
| created_at | timestamp |

Interaction types

```
view
like
reply
```

Relationship

```
User
  |
Interactions
  |
Post
```

---

# Database Relationships

```
Users
  |
  | 1 ---- N
  |
Posts
  |
  | 1 ---- N
  |
Interactions

Users
  |
  | 1 ---- N
  |
Interactions
```

---

# Suggested Indexes

Users

```
email
```

Posts

```
user_id
created_at
```

Interactions

```
user_id
post_id
type
created_at
```

These indexes improve

* Feed generation
* User interaction lookup
* Relationship scoring
* Recent post retrieval

---

# Vector Embeddings

Every post is embedded immediately after creation.

Current implementation only embeds text.

Example

```
"I love playing football every weekend."
```

↓

Embedding

↓

Stored inside Pinecone

---

## Why only text?

Images were intentionally excluded.

Reasons

* Image embedding APIs are usually paid.
* Running models locally requires significantly more compute.
* It introduces additional latency.
* Images can sometimes contradict the actual post meaning.
* For this assignment, text carries the primary semantic meaning.

Image support can easily be added later using CLIP or another multimodal embedding model.

---

# Why Pinecone?

Reasons

* Managed service
* Fast semantic search
* Easy REST API
* No infrastructure management
* Easy Laravel integration through HTTP requests

Since Laravel does not have an official SDK like Node.js, the project uses Laravel's built in HTTP client.

```
Laravel
    ↓
HTTP Request
    ↓
Pinecone REST API
```

This is slightly slower than an SDK due to HTTP overhead, but perfectly acceptable for this assignment.

---

# API Design

## Authentication

Laravel Sanctum

```
POST /register

POST /login

POST /logout
```

Authentication is token based.

---

## Create Post

```
POST /posts
```

Request

```json
{
    "text":"Hello World",
    "image_url":"optional"
}
```

Process

* Store post
* Generate authenticity score
* Generate embedding
* Upload embedding to Pinecone

Response

```json
{
    "success":true
}
```

---

## Feed

```
GET /feed
```

Response

```json
{
    "posts":[]
}
```

Returns a ranked personalized feed.

---

## Search

```
GET /search?q=football stories
```

Returns

Top semantic matches from Pinecone.

---

## Interaction

```
POST /interactions
```

Request

```json
{
    "post_id":12,
    "type":"like"
}
```

Process

* Save interaction
* Update user interests using AI
* Future feed changes automatically

---

# Feed Ranking Algorithm

The ranking combines four different signals.

## 1. Semantic Similarity

Pinecone searches using the user's interests.

Example

User interests

```
Football
Messi
World Cup
```

Posts discussing football receive a higher semantic score.

Weight

```
40%
```

---

## 2. Relationship Depth

Users naturally interact with certain creators more than others.

Instead of follows, interaction history is used.

Example

If a user repeatedly likes or replies to another person's posts, future posts from that creator receive a boost.

Relationship score is calculated by

```
SUM(interaction.weight)
```

The value is normalized between 0 and 1.

Weight

```
25%
```

---

## 3. Authenticity

Every post receives an AI generated authenticity score.

Range

```
1 - 10
```

Higher values indicate

* genuine language
* authentic content
* fewer exaggerated or artificial characteristics

Weight

```
20%
```

---

## 4. Time Decay

Newer posts should generally rank higher.

Instead of hard sorting by newest, exponential decay is applied.

```
recency = exp(-hours / 72)
```

This allows very relevant older posts to still appear.

Weight

```
15%
```

---

# Final Ranking Formula

```
Score =
Semantic × 0.40
+
Relationship × 0.25
+
Authenticity × 0.20
+
Recency × 0.15
```

Posts are sorted by this score.

---

# Feed Generation Flow

```
User opens feed

↓

Fetch user interests

↓

Semantic search in Pinecone

↓

Calculate relationship score

↓

Fetch latest posts

↓

Calculate authenticity

↓

Calculate time decay

↓

Combine scores

↓

Sort descending

↓

Return feed
```

---

# Pseudocode

```
Fetch authenticated user

Search Pinecone using user interests

Calculate relationship score from interactions

Fetch recent posts

For each post

    semantic = Pinecone score

    relationship = interaction score

    authenticity = AI score

    recency = exponential decay

    finalScore =
        semantic * 0.40 +
        relationship * 0.25 +
        authenticity * 0.20 +
        recency * 0.15

Sort posts by finalScore

Return feed
```

---

# Natural Language Search

Search does not rely on SQL LIKE.

Instead

```
User Query

↓

Embedding

↓

Pinecone

↓

Vector Similarity

↓

Top Results
```

Example

```
Funny travel stories from last week
```

Even if those exact words never appear, semantically similar posts can still be returned.

---

# AI Agentic Tools Used

Antigravity

* Generated repetitive boilerplate
* Refactored components
* Helped navigate the codebase

ChatGPT

* Discussed feed ranking
* Architecture decisions
* SQL optimization
* API improvements
* System design ideas

GitHub Copilot

* Code completion
* Laravel boilerplate
* React Native UI

AI significantly reduced development time while allowing focus on the overall architecture rather than repetitive coding.

---

# Trade-offs

## No Image Embeddings

Due to time constraints and infrastructure cost, only text embeddings were implemented.

Future versions can support multimodal embeddings.

---

## No Caching

Every feed request currently performs

* Pinecone search
* MySQL queries
* Feed scoring

A production system should cache

* user relationship scores
* semantic search results
* personalized feeds

using Redis.

---

## REST Instead of SDK

Laravel communicates with Pinecone using HTTP requests.

This introduces small network overhead compared to a native SDK.

---

## Simplified Recommendation Engine

The current implementation is intentionally lightweight.

Future improvements could include

* decay based interaction weights
* collaborative filtering
* diversity injection
* exploration vs exploitation
* online learning
* cached feed generation
* asynchronous ranking workers

---

# Future Improvements

* Redis caching
* Background workers
* Queue based embedding generation
* Image embeddings
* Real-time feed updates
* Trending topic detection
* Hybrid search combining SQL filters and vector search
* Feed pre-computation
* User clustering for collaborative recommendations

---

# Conclusion

The implemented system demonstrates a complete personalized recommendation pipeline using Laravel, MySQL, Pinecone, OpenAI embeddings, and React Native. Instead of ranking by engagement, the feed emphasizes authenticity, semantic relevance, genuine relationships, and freshness. While intentionally simplified for the assignment, the architecture is extensible and provides a strong foundation for scaling into a production recommendation system.
