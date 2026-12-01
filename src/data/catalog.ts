/**
 * Built-in starter catalog of common grocery items, grouped by category.
 *
 * Written for this project and released under the same MIT license as the
 * rest of the repository (see LICENSE). Autocomplete starts from this list
 * and then learns from what you add (see src/lib/suggest.ts).
 */
import type { Category } from './categories'

const BY_CATEGORY: Record<Category, string> = {
  Produce: `Apples, Avocados, Bananas, Bell peppers, Blackberries, Blueberries, Broccoli, Brussels sprouts,
    Cabbage, Cantaloupe, Carrots, Cauliflower, Celery, Cherries, Cherry tomatoes, Cilantro, Clementines,
    Corn on the cob, Cucumbers, Garlic, Ginger, Grapefruit, Grapes, Green beans, Green onions, Honeydew,
    Jalapeños, Kale, Kiwi, Lemons, Lettuce, Limes, Mangoes, Mushrooms, Nectarines, Onions, Oranges,
    Parsley, Peaches, Pears, Pineapple, Plums, Potatoes, Pumpkin, Radishes, Raspberries, Red onions,
    Romaine, Salad mix, Spinach, Squash, Strawberries, Sweet potatoes, Tomatoes, Watermelon, Zucchini,
    Basil, Mint, Asparagus, Beets, Shallots, Snap peas`,
  Bakery: `Bagels, Bread, Buns, Croissants, Dinner rolls, English muffins, French bread, Hamburger buns,
    Hot dog buns, Muffins, Pita bread, Sourdough bread, Tortillas, Wheat bread, White bread, Donuts,
    Cake, Cookies, Pie, Naan`,
  Deli: `Deli turkey, Deli ham, Roast beef, Salami, Pepperoni, Sliced cheese, Rotisserie chicken,
    Hummus, Potato salad, Coleslaw, Pickles, Olives, Prosciutto`,
  'Meat & Seafood': `Bacon, Beef stew meat, Chicken breasts, Chicken thighs, Chicken wings, Ground beef,
    Ground chicken, Ground turkey, Ham, Hot dogs, Lamb, Pork chops, Pork tenderloin, Ribs, Roast,
    Salmon, Sausage, Shrimp, Steak, Tilapia, Tuna steaks, Cod, Crab, Scallops, Italian sausage,
    Breakfast sausage, Whole chicken`,
  'Dairy & Eggs': `Butter, Cheddar cheese, Cottage cheese, Cream cheese, Eggs, Feta, Half and half,
    Heavy cream, Milk, Mozzarella, Parmesan, Shredded cheese, Sour cream, String cheese, Swiss cheese,
    Whipped cream, Yogurt, Greek yogurt, Almond milk, Oat milk, Coffee creamer, Buttermilk,
    Orange juice, Pie crust, Biscuit dough, Crescent rolls`,
  'Breakfast & Cereal': `Cereal, Granola, Oatmeal, Pancake mix, Maple syrup, Pop-Tarts, Breakfast bars,
    Waffles mix, Grits, Cream of wheat`,
  'Pasta, Rice & Grains': `Pasta, Spaghetti, Penne, Macaroni, Egg noodles, Lasagna noodles,
    Mac and cheese, Rice, Brown rice, Jasmine rice, Quinoa, Couscous, Ramen, Bread crumbs, Stuffing`,
  'Canned & Jarred': `Black beans, Canned chicken, Canned corn, Canned tomatoes, Chickpeas,
    Chicken broth, Beef broth, Vegetable broth, Chili, Diced tomatoes, Green chiles, Kidney beans,
    Pasta sauce, Pinto beans, Refried beans, Soup, Tomato paste, Tomato sauce, Tuna, Canned fruit,
    Applesauce, Cranberry sauce, Coconut milk, Evaporated milk, Sweetened condensed milk`,
  'Condiments & Sauces': `BBQ sauce, Hot sauce, Honey, Jam, Jelly, Ketchup, Mayonnaise, Mustard,
    Olive oil, Peanut butter, Ranch dressing, Relish, Salad dressing, Salsa, Soy sauce, Sriracha,
    Teriyaki sauce, Vegetable oil, Vinegar, Balsamic vinegar, Worcestershire sauce, Nutella,
    Cooking spray, Pesto, Alfredo sauce`,
  'Baking & Spices': `All-purpose flour, Baking powder, Baking soda, Brown sugar, Chocolate chips,
    Cocoa powder, Cornstarch, Food coloring, Powdered sugar, Sugar, Vanilla extract, Yeast,
    Cake mix, Brownie mix, Frosting, Sprinkles, Black pepper, Salt, Cinnamon, Chili powder, Cumin,
    Garlic powder, Italian seasoning, Onion powder, Oregano, Paprika, Taco seasoning, Bay leaves,
    Red pepper flakes, Nutmeg, Shortening, Marshmallows, Pecans, Walnuts, Almonds, Raisins`,
  International: `Taco shells, Tortilla chips, Enchilada sauce, Curry paste, Fish sauce, Rice noodles,
    Sesame oil, Hoisin sauce, Coconut cream, Wonton wrappers, Salsa verde`,
  Snacks: `Chips, Crackers, Goldfish, Granola bars, Popcorn, Pretzels, Trail mix, Nuts, Peanuts,
    Fruit snacks, Rice cakes, Beef jerky, Candy, Chocolate, Gum, Cheese crackers, Pita chips`,
  Beverages: `Apple juice, Beer, Coffee, Ground coffee, Coffee pods, Juice, Lemonade, Soda,
    Sparkling water, Sports drinks, Tea, Water, Bottled water, Wine, Kombucha, Hot chocolate,
    Energy drinks`,
  Frozen: `Frozen pizza, Frozen vegetables, Frozen fruit, Frozen berries, Ice cream, Frozen waffles,
    Frozen meals, Frozen fries, Chicken nuggets, Frozen burritos, Popsicles, Ice, Frozen peas,
    Frozen corn, Frozen shrimp, Tater tots, Frozen dinner rolls, Pie shells`,
  'Household & Cleaning': `Dish soap, Dishwasher detergent, Laundry detergent, Fabric softener,
    Dryer sheets, Bleach, All-purpose cleaner, Glass cleaner, Sponges, Trash bags, Light bulbs,
    Batteries, Air freshener, Disinfecting wipes, Rubber gloves`,
  'Paper & Plastic': `Paper towels, Toilet paper, Napkins, Tissues, Paper plates, Plastic cups,
    Plastic wrap, Aluminum foil, Parchment paper, Ziploc bags, Sandwich bags, Freezer bags,
    Plastic forks, Coffee filters`,
  'Personal Care': `Body wash, Conditioner, Cotton swabs, Deodorant, Floss, Hand soap, Lotion,
    Mouthwash, Razors, Shampoo, Shaving cream, Soap, Sunscreen, Toothbrush, Toothpaste,
    Feminine products, Lip balm`,
  'Health & Pharmacy': `Allergy medicine, Bandages, Cold medicine, Cough drops, Ibuprofen,
    Acetaminophen, Vitamins, Antacids, First aid kit, Hand sanitizer, Contact solution`,
  Baby: `Baby food, Baby wipes, Diapers, Formula, Diaper cream, Baby shampoo, Pull-ups`,
  Pet: `Cat food, Cat litter, Dog food, Dog treats, Cat treats, Poop bags`,
  Other: ``,
}

export interface CatalogItem {
  name: string
  category: Category
}

export const BUILT_IN_CATALOG: CatalogItem[] = Object.entries(BY_CATEGORY).flatMap(
  ([category, names]) =>
    names
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .map((name) => ({ name, category })),
)
