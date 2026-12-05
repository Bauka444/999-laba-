import AddToCartButton from './AddToCartButton';

function ProductCard({ product, featured }) {
  return (
    <article data-testid="product-card" className={featured ? 'card card--featured' : 'card'}>
      {featured && <span className="badge">Товар недели</span>}
      <img src={product.image || 'https://placehold.co/300x200'} alt={product.name} />
      <h3>{product.name}</h3>
      <p>{product.price} тг</p>
      <AddToCartButton product={product} />
    </article>
  );
}

export default ProductCard;
