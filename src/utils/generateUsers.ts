import type { User } from "../types/user";
import { TOTAL_USERS } from "../constants/pipeline";

const USER_NAMES = [
  "Priya Sharma",
  "Arun Kumar",
  "Rahul Verma",
  "Divya Menon",
  "Karthik Raj",
  "Sneha Patel",
  "Vikram Singh",
  "Ananya Rao",
  "Sanjay Gupta",
  "Meera Nair",
  "Rohan Das",
  "Kavya Reddy",
  "Aditya Shah",
  "Neha Joshi",
  "Varun Mehta",
  "Pooja Iyer",
  "Nikhil Jain",
  "Aishwarya Roy",
  "Deepak Sinha",
  "Swathi Krishnan",
];

export function generateUsers(): User[] {
  return Array.from({ length: TOTAL_USERS }, (_, index) => {
    const name = USER_NAMES[index] ?? `Salesperson ${index + 1}`;

    return {
      id: `user-${index + 1}`,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    };
  });
}
