const myBtn = document.querySelector('#myBtn');
const message = document.querySelector('#message');
const products = document.querySelector('#products');
const price = document.querySelector('#price');
const quantity = document.querySelector('#quantity');

myBtn.addEventListener('click', () => {
    addItems();
})
let product = []
function addItems() {
    product.push(products.value);
    message.textContent=product;
}