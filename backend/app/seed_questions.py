import os
import sys

# Ensure backend folder is in python path when running script directly
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy.orm import Session
from app.core.database import SessionLocal, engine, Base
from app.models.aptitude_question import AptitudeQuestion

SAMPLE_QUESTIONS = [
    # --- QUANTITATIVE ---
    {
        "question": "If 20% of a number is 50, what is 80% of that number?",
        "options": ["150", "200", "250", "300"],
        "correct_answer": "200",
        "category": "Quantitative",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Data Analyst", "Full Stack Developer", "QA Engineer"],
        "explanation": "Let the number be x. 0.20 * x = 50 => x = 250. 80% of 250 = 0.80 * 250 = 200."
    },
    {
        "question": "A article is sold for $480 at a profit of 20%. What was the cost price of the article?",
        "options": ["$380", "$400", "$420", "$440"],
        "correct_answer": "$400",
        "category": "Quantitative",
        "difficulty": "Medium",
        "role_tags": ["Data Analyst", "Software Developer", "Full Stack Developer"],
        "explanation": "Selling Price = Cost Price * 1.20 => 480 = CP * 1.20 => CP = 480 / 1.20 = $400."
    },
    {
        "question": "Worker A can complete a job in 12 days, and Worker B can complete it in 6 days. How many days will it take if they work together?",
        "options": ["3 days", "4 days", "5 days", "6 days"],
        "correct_answer": "4 days",
        "category": "Quantitative",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "Backend Developer", "QA Engineer"],
        "explanation": "Rate A = 1/12, Rate B = 1/6 = 2/12. Combined Rate = 3/12 = 1/4 per day. Total time = 4 days."
    },
    {
        "question": "A train 150 meters long passes a telegraph pole in 15 seconds. What is the speed of the train in km/h?",
        "options": ["24 km/h", "30 km/h", "36 km/h", "45 km/h"],
        "correct_answer": "36 km/h",
        "category": "Quantitative",
        "difficulty": "Medium",
        "role_tags": ["Data Analyst", "Software Developer"],
        "explanation": "Speed = Distance / Time = 150m / 15s = 10 m/s. Converting to km/h: 10 * (18/5) = 36 km/h."
    },
    {
        "question": "If two cards are drawn at random from a standard deck of 52 cards, what is the probability that both are Aces?",
        "options": ["1/221", "1/169", "1/13", "4/221"],
        "correct_answer": "1/221",
        "category": "Quantitative",
        "difficulty": "Hard",
        "role_tags": ["Data Analyst", "Data Scientist", "Software Developer"],
        "explanation": "P(First Ace) = 4/52. P(Second Ace) = 3/51. Combined Probability = (4/52) * (3/51) = (1/13) * (1/17) = 1/221."
    },

    # --- LOGICAL REASONING ---
    {
        "question": "Find the next number in the series: 3, 7, 15, 31, 63, ?",
        "options": ["95", "125", "127", "128"],
        "correct_answer": "127",
        "category": "Logical Reasoning",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Frontend Developer", "Backend Developer", "QA Engineer"],
        "explanation": "Pattern: Each number is (Previous number * 2) + 1. So 63 * 2 + 1 = 127."
    },
    {
        "question": "If 'PYTHON' is coded as 'QZUIPO' in a certain cipher, how is 'JAVA' coded?",
        "options": ["KBWB", "KWBW", "KBVB", "LXBX"],
        "correct_answer": "KBWB",
        "category": "Logical Reasoning",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "QA Engineer", "Python Developer"],
        "explanation": "Each letter is shifted by +1. J->K, A->B, V->W, A->B. Result: KBWB."
    },
    {
        "question": "Pointing to a photograph, Rakesh said, 'She is the daughter of my grandfather's only son.' How is the woman in the photograph related to Rakesh?",
        "options": ["Mother", "Sister", "Aunt", "Cousin"],
        "correct_answer": "Sister",
        "category": "Logical Reasoning",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "Full Stack Developer"],
        "explanation": "Grandfather's only son is Rakesh's father. The daughter of Rakesh's father is Rakesh's sister."
    },
    {
        "question": "Statements: All cats are animals. All animals are mammals. Conclusion 1: All cats are mammals. Conclusion 2: Some mammals are cats.",
        "options": ["Only Conclusion 1 follows", "Only Conclusion 2 follows", "Both Conclusions 1 and 2 follow", "Neither Conclusion follows"],
        "correct_answer": "Both Conclusions 1 and 2 follow",
        "category": "Logical Reasoning",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "Data Analyst", "QA Engineer"],
        "explanation": "Since Cats ⊂ Animals and Animals ⊂ Mammals, Cats ⊂ Mammals (Conclusion 1). Also, Mammals intersect Cats (Conclusion 2)."
    },

    # --- VERBAL ABILITY ---
    {
        "question": "Identify the grammatically correct sentence:",
        "options": [
            "Neither of the candidates have submitted their resume.",
            "Neither of the candidates has submitted his or her resume.",
            "Neither of the candidate have submitted their resume.",
            "Neither candidate have submit their resume."
        ],
        "correct_answer": "Neither of the candidates has submitted his or her resume.",
        "category": "Verbal Ability",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "QA Engineer", "Full Stack Developer"],
        "explanation": "'Neither' is a singular indefinite pronoun and takes a singular verb ('has')."
    },
    {
        "question": "Choose the word that is most nearly SYNONYMOUS to 'EPHEMERAL':",
        "options": ["Permanent", "Transient", "Eternal", "Substantial"],
        "correct_answer": "Transient",
        "category": "Verbal Ability",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "QA Engineer"],
        "explanation": "'Ephemeral' means lasting for a very short time, which is synonymous with 'Transient'."
    },
    {
        "question": "Choose the word that is most nearly ANTONYMOUS to 'PRUDENT':",
        "options": ["Reckless", "Cautious", "Wise", "Discreet"],
        "correct_answer": "Reckless",
        "category": "Verbal Ability",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Full Stack Developer"],
        "explanation": "'Prudent' means acting with care and thought for the future. The opposite is 'Reckless'."
    },

    # --- TECHNICAL: SQL ---
    {
        "question": "Which SQL keyword is used to eliminate duplicate records from a query result?",
        "options": ["UNIQUE", "DISTINCT", "DIFFERENT", "REMOVE DUPLICATES"],
        "correct_answer": "DISTINCT",
        "category": "SQL",
        "difficulty": "Easy",
        "role_tags": ["SQL Developer", "Backend Developer", "Data Analyst", "Full Stack Developer"],
        "explanation": "The SELECT DISTINCT statement is used to return only distinct (different) values."
    },
    {
        "question": "What is the difference between WHERE and HAVING clauses in SQL?",
        "options": [
            "WHERE filters rows before grouping; HAVING filters aggregated groups after GROUP BY.",
            "HAVING filters rows before grouping; WHERE filters aggregated groups.",
            "There is no difference; they are interchangeable.",
            "WHERE can only be used with SELECT statements; HAVING can be used with UPDATE."
        ],
        "correct_answer": "WHERE filters rows before grouping; HAVING filters aggregated groups after GROUP BY.",
        "category": "SQL",
        "difficulty": "Medium",
        "role_tags": ["SQL Developer", "Backend Developer", "Data Analyst", "Full Stack Developer"],
        "explanation": "WHERE filters individual rows prior to GROUP BY aggregation. HAVING filters the result of aggregate functions after grouping."
    },
    {
        "question": "Which type of SQL JOIN returns all rows from the left table, even if there are no matches in the right table?",
        "options": ["INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL OUTER JOIN"],
        "correct_answer": "LEFT JOIN",
        "category": "SQL",
        "difficulty": "Easy",
        "role_tags": ["SQL Developer", "Backend Developer", "Data Analyst", "Software Developer"],
        "explanation": "A LEFT JOIN returns all records from the left table and matched records from the right table. Non-matching right table columns return NULL."
    },

    # --- TECHNICAL: OOP ---
    {
        "question": "Which Object-Oriented Programming pillar allows a subclass to provide a specific implementation of a method that is already provided by its superclass?",
        "options": ["Encapsulation", "Polymorphism (Method Overriding)", "Abstraction", "Multiple Inheritance"],
        "correct_answer": "Polymorphism (Method Overriding)",
        "category": "OOP",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Java Developer", "Python Developer", "Backend Developer"],
        "explanation": "Method overriding allows a subclass to provide a specific implementation of a method defined in its parent class, demonstrating runtime polymorphism."
    },
    {
        "question": "What is the key difference between an Interface and an Abstract Class in OOP?",
        "options": [
            "An abstract class can have instance state (fields), whereas pure interfaces define contract methods without state.",
            "Interfaces support multiple inheritance in Java, while classes only support single inheritance.",
            "Abstract classes cannot have method implementations at all.",
            "Both A and B are true."
        ],
        "correct_answer": "Both A and B are true.",
        "category": "OOP",
        "difficulty": "Medium",
        "role_tags": ["Java Developer", "Software Developer", "Backend Developer", "Full Stack Developer"],
        "explanation": "Abstract classes support fields and partial implementation; interfaces declare pure contracts and enable multiple interface inheritance."
    },

    # --- TECHNICAL: DBMS ---
    {
        "question": "What does the 'A' stand for in ACID properties of Database Management Systems?",
        "options": ["Atomicity", "Availability", "Authentication", "Algorithm"],
        "correct_answer": "Atomicity",
        "category": "DBMS",
        "difficulty": "Easy",
        "role_tags": ["Backend Developer", "SQL Developer", "Software Developer", "Full Stack Developer"],
        "explanation": "ACID stands for Atomicity, Consistency, Isolation, and Durability. Atomicity ensures all operations in a transaction succeed or all fail."
    },
    {
        "question": "Which Normal Form requires that every non-key attribute must be non-transitively dependent on the primary key?",
        "options": ["1NF", "2NF", "3NF", "BCNF"],
        "correct_answer": "3NF",
        "category": "DBMS",
        "difficulty": "Hard",
        "role_tags": ["SQL Developer", "Backend Developer", "Data Analyst"],
        "explanation": "Third Normal Form (3NF) requires a relation to be in 2NF and have no transitive functional dependencies of non-prime attributes on primary keys."
    },

    # --- TECHNICAL: PROGRAMMING (Python / Java / C++) ---
    {
        "question": "In Python, what is the time complexity of looking up a key in a standard dictionary (dict) on average?",
        "options": ["O(1)", "O(log N)", "O(N)", "O(N log N)"],
        "correct_answer": "O(1)",
        "category": "Programming",
        "difficulty": "Easy",
        "role_tags": ["Python Developer", "Software Developer", "Backend Developer", "Data Scientist"],
        "explanation": "Python dictionaries are implemented using hash tables, offering O(1) average time complexity for key lookups."
    },
    {
        "question": "Which data structure operates on a Last-In, First-Out (LIFO) principle?",
        "options": ["Queue", "Stack", "Linked List", "Binary Tree"],
        "correct_answer": "Stack",
        "category": "Data Structures",
        "difficulty": "Easy",
        "role_tags": ["Software Developer", "Frontend Developer", "Backend Developer", "Full Stack Developer"],
        "explanation": "A Stack works on the LIFO principle, where elements added last are popped first."
    },
    {
        "question": "What is the worst-case time complexity of QuickSort?",
        "options": ["O(N log N)", "O(N)", "O(N^2)", "O(2^N)"],
        "correct_answer": "O(N^2)",
        "category": "Algorithms",
        "difficulty": "Medium",
        "role_tags": ["Software Developer", "Backend Developer", "Data Scientist"],
        "explanation": "QuickSort has a worst-case time complexity of O(N^2) when the pivot chosen is consistently the smallest or largest element."
    },

    # --- TECHNICAL: COMPUTER NETWORKS & SYSTEM DESIGN ---
    {
        "question": "Which OSI layer is responsible for end-to-end reliability and flow control using TCP?",
        "options": ["Network Layer", "Transport Layer", "Data Link Layer", "Session Layer"],
        "correct_answer": "Transport Layer",
        "category": "Computer Networks",
        "difficulty": "Medium",
        "role_tags": ["Backend Developer", "Software Developer", "QA Engineer"],
        "explanation": "The Transport Layer (Layer 4) handles end-to-end communication, segmentation, flow control, and error recovery (TCP/UDP)."
    },
    {
        "question": "In System Design, what is the main purpose of a Load Balancer?",
        "options": [
            "To encrypt database records at rest.",
            "To distribute incoming network traffic evenly across multiple server instances.",
            "To automatically generate database migrations.",
            "To compress client static assets."
        ],
        "correct_answer": "To distribute incoming network traffic evenly across multiple server instances.",
        "category": "System Design",
        "difficulty": "Medium",
        "role_tags": ["Backend Developer", "Full Stack Developer", "Software Developer"],
        "explanation": "A Load Balancer distributes application traffic across multiple servers to ensure high availability and responsiveness."
    },

    # --- TECHNICAL: HTML / CSS / JAVASCRIPT / REACT ---
    {
        "question": "In JavaScript, what is the output of `typeof NaN`?",
        "options": ["'undefined'", "'number'", "'NaN'", "'object'"],
        "correct_answer": "'number'",
        "category": "JavaScript",
        "difficulty": "Easy",
        "role_tags": ["Frontend Developer", "Full Stack Developer", "Software Developer"],
        "explanation": "In JavaScript, NaN stands for 'Not-a-Number', but its data type is classified as 'number'."
    },
    {
        "question": "In React, which hook is used to perform side effects such as data fetching or subscriptions in a functional component?",
        "options": ["useState", "useEffect", "useContext", "useReducer"],
        "correct_answer": "useEffect",
        "category": "React",
        "difficulty": "Easy",
        "role_tags": ["Frontend Developer", "Full Stack Developer"],
        "explanation": "useEffect lets you perform side effects in function components, replacing lifecycle methods like componentDidMount."
    },
    {
        "question": "What is the Virtual DOM in React?",
        "options": [
            "A lightweight in-memory representation of the real DOM used to compute efficient UI updates.",
            "A browser API for hardware-accelerated 3D rendering.",
            "A database cache used on the node server.",
            "An HTML5 feature replacing standard DOM nodes."
        ],
        "correct_answer": "A lightweight in-memory representation of the real DOM used to compute efficient UI updates.",
        "category": "React",
        "difficulty": "Medium",
        "role_tags": ["Frontend Developer", "Full Stack Developer"],
        "explanation": "React maintains a Virtual DOM tree in memory and reconciles changes with the real DOM efficiently via diffing."
    }
]


def seed_questions(db: Session = None):
    close_db_at_end = False
    if db is None:
        Base.metadata.create_all(bind=engine)
        db = SessionLocal()
        close_db_at_end = True

    try:
        created_count = 0
        for q_data in SAMPLE_QUESTIONS:
            # Check if question already exists to prevent duplicate seeds
            existing = db.query(AptitudeQuestion).filter(AptitudeQuestion.question == q_data["question"]).first()
            if not existing:
                q = AptitudeQuestion(**q_data)
                db.add(q)
                created_count += 1

        db.commit()
        print(f"[SUCCESS] Successfully seeded {created_count} sample aptitude questions!")
        return created_count
    except Exception as e:
        db.rollback()
        print(f"[ERROR] Error seeding questions: {e}")
        raise e
    finally:
        if close_db_at_end:
            db.close()


if __name__ == "__main__":
    seed_questions()
