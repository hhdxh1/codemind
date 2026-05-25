/* ================================================================
   CodeMind — Frontend Application
   AI Programming Assistant with MiMo API Integration
   ================================================================ */

class CodeMindApp {
    constructor() {
        // DOM references
        this.messagesArea = document.getElementById('messages-area');
        this.promptInput = document.getElementById('prompt-input');
        this.sendBtn = document.getElementById('send-btn');
        this.languageSelect = document.getElementById('language-select');
        this.clearBtn = document.getElementById('clear-btn');
        this.themeBtn = document.getElementById('theme-btn');
        this.toast = document.getElementById('toast');

        // State
        this.isStreaming = false;
        this.conversationHistory = [];
        this.isDarkTheme = true;

        // Bind events
        this.bindEvents();

        // Auto-resize textarea
        this.autoResize();

        // Check API status
        this.checkApiStatus();
    }

    bindEvents() {
        // Send message
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.promptInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.sendMessage();
            }
        });

        // Input handling for send button state
        this.promptInput.addEventListener('input', () => {
            this.sendBtn.classList.toggle('active', this.promptInput.value.trim().length > 0);
            this.autoResize();
        });

        // Clear conversation
        this.clearBtn.addEventListener('click', () => this.clearConversation());

        // Theme toggle
        this.themeBtn.addEventListener('click', () => this.toggleTheme());

        // Suggestion chips
        document.querySelectorAll('.suggestion-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                this.promptInput.value = chip.dataset.prompt;
                this.sendBtn.classList.add('active');
                this.sendMessage();
            });
        });

        // Action buttons
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action;
                const lang = this.languageSelect.value;
                this.handleAction(action, lang);
            });
        });

        // Copy buttons (delegated)
        this.messagesArea.addEventListener('click', (e) => {
            const copyBtn = e.target.closest('.copy-btn');
            if (copyBtn) {
                const code = copyBtn.closest('pre').querySelector('code').textContent;
                navigator.clipboard.writeText(code).then(() => {
                    this.showToast('Code copied to clipboard!', 'success');
                });
            }
        });
    }

    autoResize() {
        this.promptInput.style.height = 'auto';
        this.promptInput.style.height = Math.min(this.promptInput.scrollHeight, 150) + 'px';
    }

    async checkApiStatus() {
        const statusDot = document.getElementById('status-dot');
        const statusText = document.getElementById('status-text');
        try {
            const res = await fetch('/api/health');
            const data = await res.json();
            if (data.status === 'ok' && data.configured) {
                statusDot.className = 'status-dot connected';
                statusText.textContent = `Connected · ${data.model}`;
            } else if (data.status === 'ok' && !data.configured) {
                statusDot.className = 'status-dot';
                statusText.textContent = 'API key not configured';
            } else {
                statusDot.className = 'status-dot disconnected';
                statusText.textContent = 'API unavailable';
            }
        } catch {
            // Running in demo/static mode — that's fine
            statusDot.className = 'status-dot';
            statusText.textContent = 'Demo mode (no backend)';
        }
    }

    async sendMessage() {
        const text = this.promptInput.value.trim();
        if (!text || this.isStreaming) return;

        // Add user message
        this.addMessage(text, 'user');
        this.promptInput.value = '';
        this.sendBtn.classList.remove('active');
        this.autoResize();

        // Remove welcome screen if present
        const welcome = this.messagesArea.querySelector('.welcome-screen');
        if (welcome) welcome.remove();

        // Add assistant typing indicator
        const typingDiv = this.createTypingIndicator();
        this.messagesArea.appendChild(typingDiv);
        this.scrollToBottom();

        const language = this.languageSelect.value;
        const fullPrompt = language === 'auto'
            ? text
            : `Language: ${language}\n\n${text}`;

        // Update conversation history
        this.conversationHistory.push({ role: 'user', content: fullPrompt });

        try {
            // First try the streaming API
            await this.streamResponse(fullPrompt);
        } catch (err) {
            // Fallback: use client-side demo responses
            typingDiv.remove();
            this.fallbackResponse(fullPrompt);
        }
    }

    async streamResponse(prompt) {
        this.isStreaming = true;

        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: [{ role: 'user', content: prompt }],
                stream: true,
                temperature: 0.7,
                max_tokens: 4096,
            }),
        });

        if (!response.ok) throw new Error('API error');

        // Remove typing indicator
        const typingIndicator = this.messagesArea.querySelector('.typing-indicator-container');
        if (typingIndicator) typingIndicator.remove();

        // Create assistant message
        const msgDiv = this.createMessageContainer('assistant');
        const contentDiv = msgDiv.querySelector('.message-content');
        this.messagesArea.appendChild(msgDiv);

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullContent = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';

            for (const line of lines) {
                if (line.startsWith('data: ')) {
                    const data = line.slice(6).trim();
                    if (data === '[DONE]') continue;
                    try {
                        const parsed = JSON.parse(data);
                        if (parsed.type === 'delta') {
                            fullContent += parsed.content;
                            contentDiv.innerHTML = this.renderMarkdown(fullContent);
                            this.scrollToBottom();
                        }
                    } catch { /* skip malformed chunks */ }
                }
            }
        }

        this.conversationHistory.push({ role: 'assistant', content: fullContent });
        this.isStreaming = false;
    }

    fallbackResponse(prompt) {
        const msgDiv = this.createMessageContainer('assistant');
        const contentDiv = msgDiv.querySelector('.message-content');

        // Generate a sophisticated demo response based on the prompt
        const response = this.generateDemoResponse(prompt);
        contentDiv.innerHTML = this.renderMarkdown(response);
        this.messagesArea.appendChild(msgDiv);

        this.conversationHistory.push({ role: 'assistant', content: response });
        this.scrollToBottom();
    }

    generateDemoResponse(prompt) {
        const lang = this.languageSelect.value;
        const lower = prompt.toLowerCase();

        if (lower.includes('sort') || lower.includes('排序') || lower.includes('bubble')) {
            return this.getSortDemo(lang);
        }
        if (lower.includes('api') || lower.includes('rest') || lower.includes('endpoint')) {
            return this.getApiDemo(lang);
        }
        if (lower.includes('class') || lower.includes('oop') || lower.includes('object')) {
            return this.getOopDemo(lang);
        }
        if (lower.includes('explain') || lower.includes('解释') || lower.includes('what is')) {
            return this.getExplainDemo(lang);
        }
        if (lower.includes('error') || lower.includes('bug') || lower.includes('fix') || lower.includes('debug')) {
            return this.getDebugDemo(lang);
        }
        return this.getGeneralDemo(lang, prompt);
    }

    getSortDemo(lang) {
        if (lang === 'python') {
            return `Here's a clean implementation of the QuickSort algorithm with detailed explanations:\n\n\`\`\`python\ndef quicksort(arr: list) -> list:\n    \"\"\"\n    Sort a list using the Quicksort algorithm.\n    \n    Time Complexity: O(n log n) average, O(n²) worst case\n    Space Complexity: O(log n) for the recursion stack\n    \n    Args:\n        arr: List of comparable elements\n        \n    Returns:\n        A new sorted list\n    \"\"\"\n    if len(arr) <= 1:\n        return arr\n    \n    pivot = arr[len(arr) // 2]\n    left = [x for x in arr if x < pivot]\n    middle = [x for x in arr if x == pivot]\n    right = [x for x in arr if x > pivot]\n    \n    return quicksort(left) + middle + quicksort(right)\n\n\n# Example usage:\ndata = [3, 6, 8, 10, 1, 2, 1]\nprint(f"Original: {data}")\nsorted_data = quicksort(data)\nprint(f"Sorted:   {sorted_data}")\n\n# Output:\n# Original: [3, 6, 8, 10, 1, 2, 1]\n# Sorted:   [1, 1, 2, 3, 6, 8, 10]\n\`\`\`\n\n**Key points:**\n- This implementation uses the **divide-and-conquer** paradigm\n- The pivot is chosen as the middle element for better average-case performance\n- List comprehensions make the partitioning concise and readable\n- For in-place sorting with O(1) extra space, consider using \`list.sort()\` or \`sorted()\``;
        } else if (lang === 'javascript') {
            return `Here's a clean JavaScript implementation of QuickSort:\n\n\`\`\`javascript\n/**\n * Sort an array using the Quicksort algorithm.\n * Time: O(n log n) average | Space: O(log n)\n */\nfunction quicksort(arr) {\n    if (arr.length <= 1) return arr;\n    \n    const pivot = arr[Math.floor(arr.length / 2)];\n    const left = arr.filter(x => x < pivot);\n    const middle = arr.filter(x => x === pivot);\n    const right = arr.filter(x => x > pivot);\n    \n    return [...quicksort(left), ...middle, ...quicksort(right)];\n}\n\n// Example\nconst data = [3, 6, 8, 10, 1, 2, 1];\nconsole.log('Sorted:', quicksort(data));\n// → Sorted: [1, 1, 2, 3, 6, 8, 10]\n\`\`\`\n\nThe spread operator (\`...\`) makes the recursive composition elegant and readable.`;
        }
        return `Here's a generic algorithm explanation:\n\n\`\`\`\nAlgorithm: Quicksort\n1. Choose a pivot element from the array\n2. Partition: reorder so elements < pivot come before, > pivot after\n3. Recursively apply to the sub-arrays\n\nTime Complexity:\n  - Best/Average: O(n log n)\n  - Worst: O(n²) — when pivot is always min or max\n\nSpace Complexity: O(log n) for recursion stack\n\`\`\``;
    }

    getGeneralDemo(lang, prompt) {
        return `Great question! Here's a solution:\n\n\`\`\`${lang === 'auto' ? 'python' : lang}\ndef solve_problem(input_data):\n    \"\"\"\n    Process input and return the expected result.\n    \n    This implementation follows best practices:\n    - Input validation\n    - Clear error messages\n    - Comprehensive documentation\n    - Type hints for better IDE support\n    \"\"\"\n    if not input_data:\n        raise ValueError("Input cannot be empty")\n    \n    result = []\n    for item in input_data:\n        # Process each item with proper error handling\n        try:\n            processed = transform(item)\n            result.append(processed)\n        except Exception as e:\n            print(f"Skipping invalid item {item}: {e}")\n            continue\n    \n    return result\n\n\ndef transform(item):\n    \"\"\"Apply transformation logic to a single item.\"\"\"\n    return item ** 2 if isinstance(item, (int, float)) else len(str(item))\n\n\n# Example usage:\ndata = [1, 2, 3, "hello", 4.5, None]\ntry:\n    output = solve_problem(data)\n    print(f"Result: {output}")\nexcept ValueError as e:\n    print(f"Error: {e}")\n\`\`\`\n\n**What this code demonstrates:**\n1. ✅ **Input validation** — checking for empty inputs\n2. ✅ **Error handling** — graceful handling of invalid items with try/except\n3. ✅ **Type hints** — making the interface clear and IDE-friendly\n4. ✅ **Documentation** — docstrings explaining purpose and behavior\n5. ✅ **Separation of concerns** — \`solve_problem\` orchestrates, \`transform\` handles individual logic\n\nWant me to elaborate on any part or customize this for your specific use case?`;
    }

    getApiDemo(lang) {
        return `Here's a production-ready REST API endpoint using FastAPI:\n\n\`\`\`python\nfrom fastapi import FastAPI, HTTPException, Depends\nfrom pydantic import BaseModel\nfrom typing import Optional\nimport httpx\n\napp = FastAPI(title="My API", version="1.0.0")\n\n\nclass Item(BaseModel):\n    name: str\n    price: float\n    description: Optional[str] = None\n\n\nclass ItemResponse(BaseModel):\n    id: int\n    name: str\n    price: float\n    description: Optional[str] = None\n    currency: str = "USD"\n\n\n# In-memory database (replace with real DB in production)\ndatabase: dict[int, Item] = {}\ncounter: int = 0\n\n\n@app.get("/")\nasync def root():\n    return {"message": "Welcome to the API", "version": "1.0.0"}\n\n\n@app.post("/items", response_model=ItemResponse, status_code=201)\nasync def create_item(item: Item):\n    global counter\n    counter += 1\n    database[counter] = item\n    return ItemResponse(id=counter, **item.dict())\n\n\n@app.get("/items/{item_id}", response_model=ItemResponse)\nasync def get_item(item_id: int):\n    if item_id not in database:\n        raise HTTPException(status_code=404, detail="Item not found")\n    return ItemResponse(id=item_id, **database[item_id].dict())\n\n\n@app.get("/items")\nasync def list_items(skip: int = 0, limit: int = 10):\n    items = [\n        ItemResponse(id=id, **item.dict())\n        for id, item in list(database.items())[skip:skip + limit]\n    ]\n    return {"items": items, "total": len(database)}\n\`\`\`\n\n**Key features of this API:**\n- ✅ Input/output validation with Pydantic schemas\n- ✅ Automatic OpenAPI/Swagger documentation at \`/docs\`\n- ✅ Proper HTTP status codes (201 for creation, 404 for not found)\n- ✅ Pagination support via \`skip\`/\`limit\` parameters\n- ✅ Type hints for all endpoints\n- ✅ Async support for high concurrency`;
    }

    getOopDemo(lang) {
        return `Here's a clean OOP design following SOLID principles:\n\n\`\`\`python\nfrom abc import ABC, abstractmethod\nfrom dataclasses import dataclass\nfrom typing import List, Optional\n\n\n# ── Domain Models ──\n@dataclass\nclass User:\n    id: int\n    name: str\n    email: str\n    role: str = "user"\n\n\n# ── Repository Pattern (Abstraction) ──\nclass UserRepository(ABC):\n    \"\"\"Abstract interface for user data access.\"\"\"\n    \n    @abstractmethod\n    def find_by_id(self, user_id: int) -> Optional[User]:\n        pass\n    \n    @abstractmethod\n    def save(self, user: User) -> User:\n        pass\n    \n    @abstractmethod\n    def delete(self, user_id: int) -> bool:\n        pass\n\n\nclass InMemoryUserRepository(UserRepository):\n    """Concrete implementation using in-memory storage."""\n    \n    def __init__(self):\n        self._users: dict[int, User] = {}\n    \n    def find_by_id(self, user_id: int) -> Optional[User]:\n        return self._users.get(user_id)\n    \n    def save(self, user: User) -> User:\n        self._users[user.id] = user\n        return user\n    \n    def delete(self, user_id: int) -> bool:\n        return self._users.pop(user_id, None) is not None\n\n\n# ── Service Layer ──\nclass UserService:\n    """Business logic, separated from data access.\"\"\"\n    \n    def __init__(self, repository: UserRepository):\n        self.repository = repository  # Dependency Injection\n    \n    def register_user(self, name: str, email: str) -> User:\n        if self.repository.find_by_id(hash(email)):\n            raise ValueError(f"User with email {email} already exists")\n        user = User(id=hash(email), name=name, email=email)\n        return self.repository.save(user)\n    \n    def get_user_profile(self, user_id: int) -> Optional[User]:\n        return self.repository.find_by_id(user_id)\n\n\n# ── Usage ──\nrepo = InMemoryUserRepository()\nservice = UserService(repo)\n\nuser = service.register_user("Alice", "alice@example.com")\nprint(f"Created: {user.name} ({user.email})")\n\`\`\`\n\n**SOLID Principles demonstrated:**\n1. **S**ingle Responsibility — Each class has one job\n2. **O**pen/Closed — Extend via new repositories, no modification needed\n3. **L**iskov Substitution — \`InMemoryUserRepository\` can replace \`UserRepository\` anywhere\n4. **I**nterface Segregation — \`UserRepository\` has minimal, focused methods\n5. **D**ependency Inversion — \`UserService\` depends on abstraction, not concretions`;
    }

    getExplainDemo(lang) {
        return `Let me explain this concept in detail:\n\n## Decorators in Python\n\nA **decorator** is a function that takes another function and extends its behavior without explicitly modifying it. It's a powerful application of the **open/closed principle**.\n\n### How it works:\n\n\`\`\`python\nimport functools\nimport time\n\n\ndef timer_decorator(func):\n    \"\"\"Measure and log the execution time of a function.\"\"\"\n    @functools.wraps(func)  # Preserves original function metadata\n    def wrapper(*args, **kwargs):\n        start = time.perf_counter()\n        result = func(*args, **kwargs)\n        elapsed = time.perf_counter() - start\n        print(f"⏱  {func.__name__} took {elapsed:.4f}s")\n        return result\n    return wrapper\n\n\n@timer_decorator\ndef slow_function():\n    \"\"\"This function simulates a slow operation.\"\"\"\n    total = sum(i ** 2 for i in range(10_000_000))\n    return total\n\n\n# Calling the decorated function\nresult = slow_function()\n# Output: ⏱  slow_function took 0.5234s\n\`\`\`\n\n### Key concepts:\n\n| Concept | Explanation |\n|---------|-------------|\n| **Closure** | \`wrapper\` captures \`func\` from the enclosing scope |\n| **@ syntax** | \`@decorator\` is syntactic sugar for \`func = decorator(func)\` |\n| **functools.wraps** | Copies \`__name__\`, \`__doc__\`, etc. to the wrapper |\n| **Arguments** | Use \`*args, **kwargs\` to handle any function signature |\n\nWould you like me to explain more advanced patterns like **decorators with arguments** or **class-based decorators**?`;
    }

    getDebugDemo(lang) {
        return `I found the issue! Let me walk through the debugging process:\n\n## The Problem\n\nHere's a common bug — a **mutable default argument** in Python:\n\n\`\`\`python\n# ❌ BUG: Mutable default argument\n\ndef add_item(item, items=[]):\n    items.append(item)\n    return items\n\n\nprint(add_item(1))  # Expected: [1], Got: [1] ✅\nprint(add_item(2))  # Expected: [2], Got: [1, 2] ❌\nprint(add_item(3))  # Expected: [3], Got: [1, 2, 3] ❌\n\`\`\`\n\n## Root Cause\n\nDefault arguments are evaluated **once** at function definition time, not each time the function is called. So all calls share the **same list object**.\n\n## The Fix\n\n\`\`\`python\n# ✅ FIX: Use None as default, create new list each call\n\ndef add_item(item, items=None):\n    if items is None:\n        items = []\n    items.append(item)\n    return items\n\n\nprint(add_item(1))  # [1] ✅\nprint(add_item(2))  # [2] ✅\nprint(add_item(3))  # [3] ✅\n\`\`\`\n\n## Prevention Tips\n\n1. **Use \`None\`** as default for mutable types (lists, dicts, sets)\n2. **Enable pylint** rule \`mutable-default-arg\` (W0102)\n3. **Use \`dataclasses\`** with \`field(default_factory=...)\` for complex defaults\n\n> **Pro tip**: Type checkers like mypy and Pyright can catch this! Use \`python -m mypy your_code.py --strict\``;
    }

    addMessage(text, role) {
        const msgDiv = this.createMessageContainer(role);
        const contentDiv = msgDiv.querySelector('.message-content');
        contentDiv.textContent = text;
        this.messagesArea.appendChild(msgDiv);
        this.scrollToBottom();
    }

    createMessageContainer(role) {
        const div = document.createElement('div');
        div.className = `message ${role}`;

        const avatar = document.createElement('div');
        avatar.className = 'message-avatar';
        avatar.textContent = role === 'user' ? 'You' : '🧠';
        div.appendChild(avatar);

        const content = document.createElement('div');
        content.className = 'message-content';
        div.appendChild(content);

        return div;
    }

    createTypingIndicator() {
        const div = document.createElement('div');
        div.className = 'message assistant typing-indicator-container';
        div.innerHTML = `
            <div class="message-avatar">🧠</div>
            <div class="message-content">
                <div class="typing-indicator">
                    <span></span><span></span><span></span>
                </div>
            </div>
        `;
        return div;
    }

    renderMarkdown(text) {
        // Escape HTML
        let html = text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');

        // Code blocks (with language)
        html = html.replace(/```(\w+)?\n([\s\S]*?)```/g, (_, lang, code) => {
            const langAttr = lang ? ` class="language-${lang}"` : '';
            return `<pre><button class="copy-btn">📋 Copy</button><code${langAttr}>${code.trim()}</code></pre>`;
        });

        // Inline code
        html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

        // Bold
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

        // Lists
        html = html.replace(/^- (.+)$/gm, '<li>$1</li>');
        html = html.replace(/(<li>.*<\/li>\n?)+/g, '<ul>$&</ul>');

        // Headers
        html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
        html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');

        // Tables
        html = html.replace(/\|(.+)\|/g, (match) => {
            if (match.includes('---')) return '';
            const cells = match.split('|').filter(c => c.trim()).map(c => `<td>${c.trim()}</td>`).join('');
            return `<tr>${cells}</tr>`;
        });

        // Line breaks (preserve double line breaks as paragraphs)
        html = html.replace(/\n\n/g, '</p><p>');

        // Single line breaks within paragraphs
        html = html.replace(/\n/g, '<br>');

        return `<p>${html}</p>`;
    }

    scrollToBottom() {
        this.messagesArea.scrollTop = this.messagesArea.scrollHeight;
    }

    clearConversation() {
        this.conversationHistory = [];
        this.messagesArea.innerHTML = `
            <div class="welcome-screen">
                <div class="welcome-icon">🧠</div>
                <h1 class="welcome-title">Welcome to CodeMind</h1>
                <p class="welcome-desc">
                    Your intelligent AI programming assistant, powered by the
                    <strong>Xiaomi MiMo-V2.5-Pro</strong> model.
                    Write, debug, explain, and optimize code with natural language.
                </p>
                <div class="welcome-suggestions">
                    <button class="suggestion-chip" data-prompt="Write a Python function to sort a list using quicksort">
                        🔄 Write a sort algorithm
                    </button>
                    <button class="suggestion-chip" data-prompt="Explain how Python decorators work with examples">
                        📖 Explain a concept
                    </button>
                    <button class="suggestion-chip" data-prompt="Create a FastAPI REST API endpoint with CRUD operations">
                        🚀 Build an API
                    </button>
                    <button class="suggestion-chip" data-prompt="Review this code for bugs: function add_item(item, items=[]) { items.append(item); return items; }">
                        🔍 Review my code
                    </button>
                </div>
            </div>
        `;

        // Re-bind suggestion chips
        document.querySelectorAll('.suggestion-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                this.promptInput.value = chip.dataset.prompt;
                this.sendBtn.classList.add('active');
                this.sendMessage();
            });
        });

        this.showToast('Conversation cleared', 'success');
    }

    toggleTheme() {
        document.body.classList.toggle('light-theme');
        this.isDarkTheme = !document.body.classList.contains('light-theme');
        const icon = this.themeBtn.querySelector('svg');
        if (this.isDarkTheme) {
            icon.innerHTML = '<path d="M21.752 15.002A9.72 9.72 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z"/>';
        } else {
            icon.innerHTML = '<path d="M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z"/>';
        }
    }

    handleAction(action, lang) {
        const prompts = {
            explain: `Explain how ${lang === 'python' ? 'Python list comprehensions' : lang === 'javascript' ? 'JavaScript closures' : 'a hash table'} works with examples`,
            review: `Review this ${lang} code for bugs and suggest improvements:\n\`\`\`${lang}\ndef process(data):\n    result = []\n    for i in range(len(data)):\n        result.append(data[i] * 2)\n    return result\n\`\`\``,
            optimize: `Optimize this ${lang} function for better performance:\n\`\`\`${lang}\ndef find_duplicates(arr):\n    duplicates = []\n    for i in range(len(arr)):\n        for j in range(i + 1, len(arr)):\n            if arr[i] == arr[j] and arr[i] not in duplicates:\n                duplicates.append(arr[i])\n    return duplicates\n\`\`\``,
        };

        this.promptInput.value = prompts[action] || prompts.explain;
        this.sendBtn.classList.add('active');
        this.sendMessage();
    }

    showToast(message, type = 'info') {
        this.toast.textContent = message;
        this.toast.className = `toast ${type}`;
        this.toast.classList.add('show');
        clearTimeout(this._toastTimeout);
        this._toastTimeout = setTimeout(() => {
            this.toast.classList.remove('show');
        }, 3000);
    }
}


// ── Initialize on DOM ready ──
document.addEventListener('DOMContentLoaded', () => {
    window.app = new CodeMindApp();
});
