from typing import Dict, List, Optional, Any

# Curated Placement Aptitude Question Bank across 4 Core Placement Categories
APTITUDE_QUESTION_BANK = [
    # -------------------------------------------------------------
    # 1. Quantitative Aptitude (5 Questions)
    # -------------------------------------------------------------
    {
        "id": "quant_1",
        "category": "Quantitative Aptitude",
        "question_text": "A train 180 meters long is running at a speed of 54 km/h. How many seconds will it take to pass a standing pole?",
        "options": {
            "A": "10 seconds",
            "B": "12 seconds",
            "C": "14 seconds",
            "D": "15 seconds"
        },
        "correct_option": "B",
        "explanation": "Speed = 54 km/h = 54 * (5/18) = 15 m/s. Time to pass a pole = Length of train / Speed = 180 / 15 = 12 seconds."
    },
    {
        "id": "quant_2",
        "category": "Quantitative Aptitude",
        "question_text": "A shopkeeper marks an article at 40% above its cost price and offers a discount of 25% on the marked price. What is the net profit percentage?",
        "options": {
            "A": "5%",
            "B": "8%",
            "C": "10%",
            "D": "15%"
        },
        "correct_option": "A",
        "explanation": "Let Cost Price = 100. Marked Price = 140. Selling Price after 25% discount = 140 * 0.75 = 105. Net Profit = 105 - 100 = 5%."
    },
    {
        "id": "quant_3",
        "category": "Quantitative Aptitude",
        "question_text": "If 12 men or 18 women can reap a harvest field in 14 days, in how many days can 8 men and 16 women reap the same field?",
        "options": {
            "A": "7 days",
            "B": "9 days",
            "C": "10 days",
            "D": "12 days"
        },
        "correct_option": "B",
        "explanation": "12 Men = 18 Women => 1 Man = 1.5 Women. Total work = 18 * 14 = 252 women-days. 8 Men + 16 Women = (8 * 1.5) + 16 = 28 Women. Days = 252 / 28 = 9 days."
    },
    {
        "id": "quant_4",
        "category": "Quantitative Aptitude",
        "question_text": "Two fair six-sided dice are rolled simultaneously. What is the probability that the sum of the numbers showing is at least 9?",
        "options": {
            "A": "5/18",
            "B": "1/4",
            "C": "7/36",
            "D": "1/3"
        },
        "correct_option": "A",
        "explanation": "Total outcomes = 36. Outcomes with sum >= 9: Sum 9: (3,6),(4,5),(5,4),(6,3) [4]; Sum 10: (4,6),(5,5),(6,4) [3]; Sum 11: (5,6),(6,5) [2]; Sum 12: (6,6) [1]. Total favorable = 4+3+2+1 = 10. Probability = 10/36 = 5/18."
    },
    {
        "id": "quant_5",
        "category": "Quantitative Aptitude",
        "question_text": "The average age of 24 students and their teacher is 15 years. If the teacher's age is excluded, the average reduces by 1 year. What is the age of the teacher?",
        "options": {
            "A": "35 years",
            "B": "38 years",
            "C": "39 years",
            "D": "42 years"
        },
        "correct_option": "C",
        "explanation": "Total age of 25 persons = 25 * 15 = 375. Total age of 24 students = 24 * 14 = 336. Teacher's age = 375 - 336 = 39 years."
    },

    # -------------------------------------------------------------
    # 2. Logical Reasoning (5 Questions)
    # -------------------------------------------------------------
    {
        "id": "log_1",
        "category": "Logical Reasoning",
        "question_text": "Find the missing number in the sequence: 4, 9, 25, 49, 121, 169, ?",
        "options": {
            "A": "196",
            "B": "225",
            "C": "256",
            "D": "289"
        },
        "correct_option": "D",
        "explanation": "These are squares of consecutive prime numbers: 2^2=4, 3^2=9, 5^2=25, 7^2=49, 11^2=121, 13^2=169, 17^2=289."
    },
    {
        "id": "log_2",
        "category": "Logical Reasoning",
        "question_text": "Statements: All routers are switches. Some switches are firewalls. Conclusions: I. Some routers are firewalls. II. Some switches are routers.",
        "options": {
            "A": "Only Conclusion I follows",
            "B": "Only Conclusion II follows",
            "C": "Both I and II follow",
            "D": "Neither I nor II follows"
        },
        "correct_option": "B",
        "explanation": "Since all routers are switches, some switches must be routers (Conclusion II follows). However, firewalls may only intersect with non-router switches, so Conclusion I does not necessarily follow."
    },
    {
        "id": "log_3",
        "category": "Logical Reasoning",
        "question_text": "Pointing to a photograph, Rohit says, 'She is the daughter of the only son of my grandfather.' How is Rohit related to the person in the photograph?",
        "options": {
            "A": "Brother",
            "B": "Uncle",
            "C": "Cousin",
            "D": "Father"
        },
        "correct_option": "A",
        "explanation": "The only son of Rohit's grandfather is Rohit's father. The daughter of Rohit's father is Rohit's sister. Hence, Rohit is her brother."
    },
    {
        "id": "log_4",
        "category": "Logical Reasoning",
        "question_text": "In a certain code language, 'CLOUD' is written as 'ENQWF'. How is 'STORM' coded in that same language?",
        "options": {
            "A": "UVQTO",
            "B": "UVQTN",
            "C": "UUQTO",
            "D": "VVRTO"
        },
        "correct_option": "A",
        "explanation": "Pattern: +2 letters forward for each position. S+2=U, T+2=V, O+2=Q, R+2=T, M+2=O. Result is 'UVQTO'."
    },
    {
        "id": "log_5",
        "category": "Logical Reasoning",
        "question_text": "Five colleagues A, B, C, D, and E sit in a straight line facing North. C sits in the exact middle. A is at the extreme left. B is immediately right of C. D is at the extreme right. Who sits between A and C?",
        "options": {
            "A": "B",
            "B": "D",
            "C": "E",
            "D": "Cannot be determined"
        },
        "correct_option": "C",
        "explanation": "Line positions from left to right: Position 1: A, Position 3: C, Position 4: B, Position 5: D. The remaining Position 2 must be occupied by E."
    },

    # -------------------------------------------------------------
    # 3. Verbal Ability (5 Questions)
    # -------------------------------------------------------------
    {
        "id": "verb_1",
        "category": "Verbal Ability",
        "question_text": "Choose the most appropriate synonym for the word 'PRAGMATIC':",
        "options": {
            "A": "Theoretical",
            "B": "Realistic",
            "C": "Optimistic",
            "D": "Dogmatic"
        },
        "correct_option": "B",
        "explanation": "'Pragmatic' means dealing with things sensibly and realistically based on practical rather than theoretical considerations."
    },
    {
        "id": "verb_2",
        "category": "Verbal Ability",
        "question_text": "Select the sentence with correct subject-verb agreement and punctuation:",
        "options": {
            "A": "Neither the manager nor the engineers was available for the incident triage.",
            "B": "Neither the manager nor the engineers were available for the incident triage.",
            "C": "Neither the manager or the engineers was available for the incident triage.",
            "D": "Neither the manager nor the engineers are available, in the triage yesterday."
        },
        "correct_option": "B",
        "explanation": "When 'neither...nor' connects two subjects, the verb agrees with the closer subject ('engineers' is plural -> 'were available')."
    },
    {
        "id": "verb_3",
        "category": "Verbal Ability",
        "question_text": "Identify the antonym of 'EPHEMERAL':",
        "options": {
            "A": "Transient",
            "B": "Permanent",
            "C": "Fleeting",
            "D": "Momentary"
        },
        "correct_option": "B",
        "explanation": "'Ephemeral' means lasting for a very short time. The direct antonym is 'Permanent'."
    },
    {
        "id": "verb_4",
        "category": "Verbal Ability",
        "question_text": "Complete the idiom: 'The engineering team burned the _____ oil to deliver the microservice release on schedule.'",
        "options": {
            "A": "morning",
            "B": "midnight",
            "C": "engine",
            "D": "winter"
        },
        "correct_option": "B",
        "explanation": "The standard English idiom is 'burn the midnight oil', which means to work late into the night."
    },
    {
        "id": "verb_5",
        "category": "Verbal Ability",
        "question_text": "Choose the correct preposition: 'The distributed database cluster was resilient _____ network partitions.'",
        "options": {
            "A": "with",
            "B": "against",
            "C": "for",
            "D": "from"
        },
        "correct_option": "B",
        "explanation": "The adjective 'resilient' pairs with 'against' or 'to' (e.g., resilient against partitions / resilient to failure)."
    },

    # -------------------------------------------------------------
    # 4. Technical Problem Solving (5 Questions)
    # -------------------------------------------------------------
    {
        "id": "tech_1",
        "category": "Technical Problem Solving",
        "question_text": "What is the worst-case time complexity of searching an element in a Balanced Binary Search Tree (such as AVL or Red-Black Tree) containing N nodes?",
        "options": {
            "A": "O(1)",
            "B": "O(log N)",
            "C": "O(N)",
            "D": "O(N log N)"
        },
        "correct_option": "B",
        "explanation": "In a self-balancing binary search tree, the maximum height is guaranteed to be O(log N). Thus, search, insertion, and deletion operate in O(log N) worst-case time."
    },
    {
        "id": "tech_2",
        "category": "Technical Problem Solving",
        "question_text": "Which HTTP method should be used according to RESTful architectural principles when updating only a partial subset of fields in an existing resource?",
        "options": {
            "A": "PUT",
            "B": "POST",
            "C": "PATCH",
            "D": "UPDATE"
        },
        "correct_option": "C",
        "explanation": "In RFC 5789, PATCH is defined for applying partial modifications to a resource, whereas PUT replaces the entire entity."
    },
    {
        "id": "tech_3",
        "category": "Technical Problem Solving",
        "question_text": "In relational databases, which SQL clause is used to filter records AFTER an aggregation operation (like GROUP BY and SUM/COUNT)?",
        "options": {
            "A": "WHERE",
            "B": "HAVING",
            "C": "FILTER BY",
            "D": "ORDER BY"
        },
        "correct_option": "B",
        "explanation": "WHERE filters rows before grouping occurs, while HAVING filters aggregated group results produced by GROUP BY."
    },
    {
        "id": "tech_4",
        "category": "Technical Problem Solving",
        "question_text": "Which data structure follows the LIFO (Last-In, First-Out) principle and is universally used for function call stacks and recursive backtracking?",
        "options": {
            "A": "Queue",
            "B": "Stack",
            "C": "Linked List",
            "D": "Heap"
        },
        "correct_option": "B",
        "explanation": "A Stack operates on the LIFO principle. The most recently pushed frame is popped first when returning from a function."
    },
    {
        "id": "tech_5",
        "category": "Technical Problem Solving",
        "question_text": "In the context of the CAP Theorem for distributed systems, what does the 'P' stand for?",
        "options": {
            "A": "Performance",
            "B": "Partition Tolerance",
            "C": "Persistence",
            "D": "Parallelism"
        },
        "correct_option": "B",
        "explanation": "The CAP Theorem states that a distributed data store can simultaneously provide at most two out of: Consistency, Availability, and Partition Tolerance (P)."
    }
]


class AptitudeEvaluationService:
    @staticmethod
    def get_questions(include_answers: bool = False) -> List[Dict[str, Any]]:
        """
        Returns list of questions from question bank.
        If include_answers is False, strips correct_option and explanation for safe test delivery.
        """
        results = []
        for q in APTITUDE_QUESTION_BANK:
            item = {
                "id": q["id"],
                "category": q["category"],
                "question_text": q["question_text"],
                "options": q["options"]
            }
            if include_answers:
                item["correct_option"] = q["correct_option"]
                item["explanation"] = q["explanation"]
            results.append(item)
        return results

    @staticmethod
    def evaluate_submission(
        submitted_answers: Optional[Dict[str, str]] = None,
        time_taken_seconds: int = 0,
        custom_questions: Optional[List[Any]] = None
    ) -> Dict[str, Any]:
        """
        Evaluates candidate's submitted answers against the question bank or custom test session questions.
        
        Handles:
          - zero attempted questions safely
          - total, attempted, unattempted, correct, incorrect counts
          - accuracy percentage (0.0 to 100.0)
          - overall score percentage (0.0 to 100.0)
          - category-wise metrics
          - dynamically derived strengths and weaknesses
          - detailed question breakdown summary
          - both DB AptitudeQuestion instances and question bank dicts
        """
        questions = custom_questions if custom_questions is not None else APTITUDE_QUESTION_BANK
        total_questions = len(questions)
        submitted = submitted_answers or {}

        attempted_count = 0
        correct_count = 0
        incorrect_count = 0

        # Initialize category buckets
        categories_map: Dict[str, Dict[str, Any]] = {}
        for q in questions:
            cat = getattr(q, "category", None) if hasattr(q, "category") else q.get("category")
            cat = cat or "General Aptitude"
            if cat not in categories_map:
                categories_map[cat] = {
                    "total": 0,
                    "attempted": 0,
                    "unattempted": 0,
                    "correct": 0,
                    "incorrect": 0,
                    "accuracy": 0.0,
                    "score": 0.0
                }
            categories_map[cat]["total"] += 1

        answers_summary: List[Dict[str, Any]] = []

        for q in questions:
            if hasattr(q, "id"):
                qid = str(q.id)
                cat = getattr(q, "category", "General Aptitude") or "General Aptitude"
                q_text = getattr(q, "question", "")
                options = getattr(q, "options", [])
                correct_ans = getattr(q, "correct_answer", "")
                explanation = getattr(q, "explanation", "") or ""
            else:
                qid = str(q.get("id"))
                cat = q.get("category", "General Aptitude") or "General Aptitude"
                q_text = q.get("question_text", q.get("question", ""))
                options = q.get("options", [])
                correct_ans = q.get("correct_option", q.get("correct_answer", ""))
                explanation = q.get("explanation", "") or ""

            # Check user submitted answer by string key or int key
            raw_user_choice = submitted.get(qid)
            if raw_user_choice is None and qid.isdigit():
                raw_user_choice = submitted.get(int(qid))

            user_choice = str(raw_user_choice).strip() if raw_user_choice is not None else None
            is_attempted = user_choice is not None and len(user_choice) > 0
            is_correct = False

            if is_attempted:
                attempted_count += 1
                categories_map[cat]["attempted"] += 1

                # Normalize check:
                norm_user = user_choice.strip().lower()
                norm_corr = str(correct_ans).strip().lower()

                if norm_user == norm_corr:
                    is_correct = True
                elif isinstance(options, dict):
                    # Options is {"A": "val", "B": "val"}
                    if user_choice.upper() == str(correct_ans).strip().upper():
                        is_correct = True
                    elif options.get(user_choice.upper(), "").strip().lower() == norm_corr:
                        is_correct = True
                elif isinstance(options, list):
                    # Options is ["val1", "val2", ...]
                    letter_map = {"a": 0, "b": 1, "c": 2, "d": 3}
                    if norm_user in letter_map:
                        idx = letter_map[norm_user]
                        if idx < len(options) and str(options[idx]).strip().lower() == norm_corr:
                            is_correct = True
                    if norm_corr in letter_map:
                        idx = letter_map[norm_corr]
                        if idx < len(options) and str(options[idx]).strip().lower() == norm_user:
                            is_correct = True

                if is_correct:
                    correct_count += 1
                    categories_map[cat]["correct"] += 1
                else:
                    incorrect_count += 1
                    categories_map[cat]["incorrect"] += 1
            else:
                categories_map[cat]["unattempted"] += 1

            user_val = raw_user_choice if is_attempted else None
            answers_summary.append({
                "id": int(qid) if qid.isdigit() else qid,
                "question_id": qid,
                "category": cat,
                "question": q_text,
                "question_text": q_text,
                "options": options,
                "selected_option": user_val,
                "user_answer": user_val,
                "correct_option": correct_ans,
                "correct_answer": correct_ans,
                "is_correct": is_correct,
                "status": "correct" if is_correct else ("incorrect" if is_attempted else "unattempted"),
                "explanation": explanation
            })

        unattempted_count = total_questions - attempted_count

        # Safe accuracy and overall score calculations
        accuracy = round((correct_count / attempted_count) * 100.0, 2) if attempted_count > 0 else 0.0
        overall_score = round((correct_count / total_questions) * 100.0, 2) if total_questions > 0 else 0.0

        # Calculate category scores and accuracies
        section_scores: Dict[str, float] = {}
        for cat, stats in categories_map.items():
            tot = stats["total"]
            att = stats["attempted"]
            cor = stats["correct"]
            stats["unattempted"] = tot - att
            stats["accuracy"] = round((cor / att) * 100.0, 2) if att > 0 else 0.0
            stats["score"] = round((cor / tot) * 100.0, 2) if tot > 0 else 0.0
            section_scores[cat] = stats["score"]

        # Ensure standardized lowercase section keys for compatibility with dashboard
        section_key_map = {
            "quant": ["quant"],
            "logical": ["logic"],
            "verbal": ["verbal"],
            "technical": ["tech", "sql", "program", "dbms", "algorithm", "data structure", "system", "os", "network"]
        }
        for std_key, keywords in section_key_map.items():
            matching_scores = [
                stats["score"] for cat, stats in categories_map.items()
                if any(kw in cat.lower() for kw in keywords) and stats["total"] > 0
            ]
            if matching_scores and std_key not in section_scores:
                section_scores[std_key] = round(sum(matching_scores) / len(matching_scores), 2)

        # Dynamically determine strengths & weaknesses based on actual category performance
        strengths: List[str] = []
        weaknesses: List[str] = []

        sorted_categories = sorted(categories_map.items(), key=lambda x: x[1]["score"], reverse=True)

        for cat, stats in sorted_categories:
            if stats["score"] >= 75.0:
                strengths.append(f"{cat} ({stats['score']}%)")
            elif stats["score"] < 70.0:
                weaknesses.append(f"{cat} ({stats['score']}%)")

        # Fallbacks to ensure non-empty actionable insights
        if not strengths:
            top_cat = sorted_categories[0]
            if top_cat[1]["score"] > 0:
                strengths.append(f"{top_cat[0]} ({top_cat[1]['score']}%)")
            else:
                strengths.append("Foundational Logic Review")

        if not weaknesses:
            lowest_cat = sorted_categories[-1]
            weaknesses.append(f"{lowest_cat[0]} Time & Optimization ({lowest_cat[1]['score']}%)")

        return {
            "total_questions": total_questions,
            "attempted_questions": attempted_count,
            "unattempted_questions": unattempted_count,
            "correct_answers": correct_count,
            "incorrect_answers": incorrect_count,
            "accuracy": accuracy,
            "total_score": overall_score,
            "time_taken_seconds": max(0, int(time_taken_seconds or 0)),
            "section_scores": section_scores,
            "category_scores": categories_map,
            "strengths": strengths,
            "weaknesses": weaknesses,
            "answers_summary": answers_summary
        }

    @staticmethod
    def evaluate_test_session(test_session: Any, db: Any, time_taken_seconds: Optional[int] = None) -> Dict[str, Any]:
        """
        Evaluates a candidate's AptitudeTestSession using the actual questions
        stored in test_session.question_ids from the database.
        """
        from app.models.aptitude_question import AptitudeQuestion
        
        q_ids = test_session.question_ids or []
        if not q_ids:
            return AptitudeEvaluationService.evaluate_submission(
                submitted_answers=test_session.user_answers or {},
                time_taken_seconds=time_taken_seconds or 0
            )

        questions = db.query(AptitudeQuestion).filter(AptitudeQuestion.id.in_(q_ids)).all()
        q_map = {q.id: q for q in questions}
        ordered_questions = [q_map[qid] for qid in q_ids if qid in q_map]

        duration = time_taken_seconds
        if duration is None and getattr(test_session, "submitted_at", None) and getattr(test_session, "start_time", None):
            duration = int((test_session.submitted_at - test_session.start_time).total_seconds())

        return AptitudeEvaluationService.evaluate_submission(
            submitted_answers=test_session.user_answers or {},
            time_taken_seconds=duration or 0,
            custom_questions=ordered_questions
        )

