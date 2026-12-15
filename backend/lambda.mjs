import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { createHandler } from './handler.mjs';

const database = DynamoDBDocumentClient.from(new DynamoDBClient());
const TableName = process.env.LEADERBOARD_TABLE;
const id = 'global';

export const handler = createHandler({
  async read() {
    const { Item } = await database.send(new GetCommand({ TableName, Key: { id }, ConsistentRead: true }));
    return Item ?? { version: 0, scores: [] };
  },

  async replace(version, scores) {
    // Comprueba la versión leída para evitar que dos envíos simultáneos se sobrescriban.
    const condition = version === 0
      ? { ConditionExpression: 'attribute_not_exists(id)' }
      : {
          ConditionExpression: '#version = :expected',
          ExpressionAttributeNames: { '#version': 'version' },
          ExpressionAttributeValues: { ':expected': version },
        };
    try {
      await database.send(new PutCommand({ TableName, Item: { id, version: version + 1, scores }, ...condition }));
      return true;
    } catch (error) {
      if (error.name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  },
});
